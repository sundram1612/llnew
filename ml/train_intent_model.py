#!/usr/bin/env python3
"""
StudySpot Intent Classifier — from-scratch training pipeline (Python 3).

No scikit-learn / NumPy / PyTorch required.

Pipeline:
  1. Unicode-aware tokenization with unigrams + bigrams
  2. Train-only TF-IDF fitting (sublinear TF, smooth IDF, L2 normalization)
  3. Multinomial logistic regression trained with mini-batch Adam
  4. Stratified train / validation / test split
  5. Early stopping on validation cross-entropy
  6. Accuracy, macro-F1, per-intent metrics and confusion matrix
  7. Export of the final all-data model to lib/assistant/model.json

IMPORTANT:
  The Next.js inference tokenizer MUST implement the same tokenization,
  TF transform, IDF lookup and L2 normalization as this file.
"""

from __future__ import annotations

import csv
import json
import math
import random
import re
from collections import Counter, defaultdict
from pathlib import Path
from typing import Iterable

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT / "ml" / "intents.csv"
OUT_PATH = ROOT / "lib" / "assistant" / "model.json"

SEED = 42
TEST_RATIO = 0.20
VALIDATION_RATIO = 0.15       # fraction of the remaining training pool
MAX_EPOCHS = 1200
BATCH_SIZE = 16
LEARNING_RATE = 0.012
BETA1 = 0.9
BETA2 = 0.999
ADAM_EPSILON = 1e-8
L2_LAMBDA = 0.0006
PATIENCE = 60
MIN_DELTA = 1e-4
MIN_DF = 1
MAX_FEATURES = 12000
CONFIDENCE_THRESHOLD = 0.55
MARGIN_THRESHOLD = 0.12

# Do not remove "my", "book", "cancel", "not", etc. These can change intent.
TOKEN_RE = re.compile(r"[^\W_]+", flags=re.UNICODE)


def tokenize(text: str) -> list[str]:
    """Unicode-aware word tokens; preserves intent-bearing words."""
    return [token for token in TOKEN_RE.findall(text.casefold()) if token]


def make_features(tokens: list[str]) -> list[str]:
    """Unigrams and adjacent bigrams, namespaced to avoid collisions."""
    features = [f"u:{token}" for token in tokens]
    features.extend(
        f"b:{tokens[i]} {tokens[i + 1]}"
        for i in range(len(tokens) - 1)
    )
    return features


def load_dataset(path: Path) -> list[tuple[str, str]]:
    if not path.exists():
        raise FileNotFoundError(f"Dataset not found: {path}")

    rows: list[tuple[str, str]] = []
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        required = {"text", "intent"}
        if not reader.fieldnames or not required.issubset(reader.fieldnames):
            raise ValueError("CSV must contain columns named: text,intent")

        for line_no, row in enumerate(reader, start=2):
            text = (row.get("text") or "").strip()
            intent = (row.get("intent") or "").strip()
            if text and intent:
                rows.append((text, intent))
            elif text or intent:
                print(f"Warning: skipping incomplete row at CSV line {line_no}")

    if not rows:
        raise ValueError("No valid (text, intent) rows found.")

    return rows


def stratified_split(
    rows: list[tuple[str, str]], ratio: float, seed: int
) -> tuple[list[tuple[str, str]], list[tuple[str, str]]]:
    rng = random.Random(seed)
    grouped: dict[str, list[tuple[str, str]]] = defaultdict(list)
    for row in rows:
        grouped[row[1]].append(row)

    left: list[tuple[str, str]] = []
    right: list[tuple[str, str]] = []

    for label, items in sorted(grouped.items()):
        rng.shuffle(items)
        if len(items) < 3:
            raise ValueError(
                f"Intent '{label}' has only {len(items)} samples. "
                "At least 3 are required for train/validation/test evaluation."
            )
        n_right = max(1, round(len(items) * ratio))
        n_right = min(n_right, len(items) - 2)
        right.extend(items[:n_right])
        left.extend(items[n_right:])

    rng.shuffle(left)
    rng.shuffle(right)
    return left, right


def fit_tfidf(
    texts: Iterable[str],
) -> tuple[dict[str, int], list[float]]:
    docs = [make_features(tokenize(text)) for text in texts]
    df: Counter[str] = Counter()
    for features in docs:
        df.update(set(features))

    candidates = [
        feature for feature, count in df.items()
        if count >= MIN_DF
    ]
    # Deterministic cap: frequent features first, lexical tie-break.
    candidates.sort(key=lambda feature: (-df[feature], feature))
    candidates = candidates[:MAX_FEATURES]
    vocab_tokens = sorted(candidates)
    vocab = {feature: index for index, feature in enumerate(vocab_tokens)}

    n_docs = len(docs)
    idf = [
        math.log((1.0 + n_docs) / (1.0 + df[feature])) + 1.0
        for feature in vocab_tokens
    ]
    return vocab, idf


def vectorize(
    text: str, vocab: dict[str, int], idf: list[float]
) -> dict[int, float]:
    counts = Counter(make_features(tokenize(text)))
    vector: dict[int, float] = {}

    for feature, tf in counts.items():
        index = vocab.get(feature)
        if index is not None:
            vector[index] = (1.0 + math.log(tf)) * idf[index]

    norm = math.sqrt(sum(value * value for value in vector.values()))
    if norm:
        for index in vector:
            vector[index] /= norm
    return vector


def softmax(logits: list[float]) -> list[float]:
    maximum = max(logits)
    exp_values = [math.exp(max(-60.0, value - maximum)) for value in logits]
    total = sum(exp_values)
    return [value / total for value in exp_values]


def logits_for(
    vector: dict[int, float],
    weights: list[list[float]],
    bias: list[float],
) -> list[float]:
    result = []
    for class_index, row in enumerate(weights):
        score = bias[class_index]
        for feature_index, value in vector.items():
            score += row[feature_index] * value
        result.append(score)
    return result


def cross_entropy(
    X: list[dict[int, float]],
    y: list[int],
    weights: list[list[float]],
    bias: list[float],
    l2: float,
) -> float:
    if not y:
        return 0.0
    loss = 0.0
    for vector, target in zip(X, y):
        probabilities = softmax(logits_for(vector, weights, bias))
        loss -= math.log(max(probabilities[target], 1e-12))
    regularization = 0.5 * l2 * sum(
        weight * weight for row in weights for weight in row
    )
    return loss / len(y) + regularization


def train_model(
    X: list[dict[int, float]],
    y: list[int],
    n_features: int,
    n_classes: int,
    validation: tuple[list[dict[int, float]], list[int]] | None = None,
    max_epochs: int = MAX_EPOCHS,
) -> tuple[list[list[float]], list[float], int]:
    if not X:
        raise ValueError("Training split is empty.")

    rng = random.Random(SEED)
    weights = [[0.0] * n_features for _ in range(n_classes)]
    bias = [0.0] * n_classes

    # Adam optimizer state.
    mw = [[0.0] * n_features for _ in range(n_classes)]
    vw = [[0.0] * n_features for _ in range(n_classes)]
    mb = [0.0] * n_classes
    vb = [0.0] * n_classes

    best_weights = [row[:] for row in weights]
    best_bias = bias[:]
    best_loss = float("inf")
    best_epoch = 0
    stale_epochs = 0
    step = 0

    indices = list(range(len(X)))

    for epoch in range(1, max_epochs + 1):
        rng.shuffle(indices)

        for start in range(0, len(indices), BATCH_SIZE):
            batch_indices = indices[start:start + BATCH_SIZE]
            batch_size = len(batch_indices)
            grad_w = [[0.0] * n_features for _ in range(n_classes)]
            grad_b = [0.0] * n_classes

            for sample_index in batch_indices:
                vector = X[sample_index]
                target = y[sample_index]
                probabilities = softmax(logits_for(vector, weights, bias))

                for class_index in range(n_classes):
                    error = probabilities[class_index] - (
                        1.0 if class_index == target else 0.0
                    )
                    grad_b[class_index] += error
                    row_grad = grad_w[class_index]
                    for feature_index, value in vector.items():
                        row_grad[feature_index] += error * value

            step += 1
            correction1 = 1.0 - BETA1 ** step
            correction2 = 1.0 - BETA2 ** step

            for class_index in range(n_classes):
                bias_gradient = grad_b[class_index] / batch_size
                mb[class_index] = BETA1 * mb[class_index] + (1 - BETA1) * bias_gradient
                vb[class_index] = BETA2 * vb[class_index] + (1 - BETA2) * bias_gradient ** 2
                bias[class_index] -= LEARNING_RATE * (
                    (mb[class_index] / correction1)
                    / (math.sqrt(vb[class_index] / correction2) + ADAM_EPSILON)
                )

                for feature_index in range(n_features):
                    gradient = (
                        grad_w[class_index][feature_index] / batch_size
                        + L2_LAMBDA * weights[class_index][feature_index]
                    )
                    mw[class_index][feature_index] = (
                        BETA1 * mw[class_index][feature_index]
                        + (1 - BETA1) * gradient
                    )
                    vw[class_index][feature_index] = (
                        BETA2 * vw[class_index][feature_index]
                        + (1 - BETA2) * gradient * gradient
                    )
                    m_hat = mw[class_index][feature_index] / correction1
                    v_hat = vw[class_index][feature_index] / correction2
                    weights[class_index][feature_index] -= LEARNING_RATE * (
                        m_hat / (math.sqrt(v_hat) + ADAM_EPSILON)
                    )

        if validation:
            val_X, val_y = validation
            current_loss = cross_entropy(val_X, val_y, weights, bias, L2_LAMBDA)
        else:
            current_loss = cross_entropy(X, y, weights, bias, L2_LAMBDA)

        if current_loss < best_loss - MIN_DELTA:
            best_loss = current_loss
            best_weights = [row[:] for row in weights]
            best_bias = bias[:]
            best_epoch = epoch
            stale_epochs = 0
        else:
            stale_epochs += 1

        if epoch == 1 or epoch % 25 == 0:
            print(f"Epoch {epoch:4d} | validation loss: {current_loss:.5f}")

        if validation and stale_epochs >= PATIENCE:
            print(f"Early stopping at epoch {epoch}; best epoch was {best_epoch}.")
            break

    return best_weights, best_bias, max(1, best_epoch)


def predict(
    vector: dict[int, float],
    weights: list[list[float]],
    bias: list[float],
) -> tuple[int, list[float]]:
    probabilities = softmax(logits_for(vector, weights, bias))
    best = max(range(len(probabilities)), key=probabilities.__getitem__)
    return best, probabilities


def metric_report(
    X: list[dict[int, float]],
    y: list[int],
    weights: list[list[float]],
    bias: list[float],
    classes: list[str],
) -> dict:
    n_classes = len(classes)
    matrix = [[0 for _ in range(n_classes)] for _ in range(n_classes)]

    for vector, actual in zip(X, y):
        predicted, _ = predict(vector, weights, bias)
        matrix[actual][predicted] += 1

    per_class = {}
    f1_values = []
    for index, name in enumerate(classes):
        tp = matrix[index][index]
        fp = sum(matrix[row][index] for row in range(n_classes) if row != index)
        fn = sum(matrix[index][col] for col in range(n_classes) if col != index)
        precision = tp / (tp + fp) if tp + fp else 0.0
        recall = tp / (tp + fn) if tp + fn else 0.0
        f1 = (
            2 * precision * recall / (precision + recall)
            if precision + recall else 0.0
        )
        per_class[name] = {
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1": round(f1, 4),
            "support": sum(matrix[index]),
        }
        f1_values.append(f1)

    total = sum(sum(row) for row in matrix)
    correct = sum(matrix[i][i] for i in range(n_classes))
    return {
        "accuracy": round(correct / total, 4) if total else 0.0,
        "macroF1": round(sum(f1_values) / n_classes, 4) if n_classes else 0.0,
        "perClass": per_class,
        "confusionMatrix": matrix,
    }


def main() -> None:
    rows = load_dataset(DATA_PATH)

    # Report exact duplicate utterances: they can inflate apparent performance.
    normalized = [(text.casefold().strip(), label) for text, label in rows]
    duplicate_count = len(normalized) - len(set(normalized))
    if duplicate_count:
        print(f"Warning: found {duplicate_count} duplicate text/label rows.")

    classes = sorted({label for _, label in rows})
    label_to_index = {label: index for index, label in enumerate(classes)}
    counts = Counter(label for _, label in rows)

    print(f"Loaded {len(rows)} examples across {len(classes)} intents.")
    for label in classes:
        print(f"  {label:22s} {counts[label]:4d}")

    train_pool, test_rows = stratified_split(rows, TEST_RATIO, SEED)
    train_rows, validation_rows = stratified_split(
        train_pool, VALIDATION_RATIO, SEED + 1
    )

    # Fit preprocessing only on training data during evaluation.
    eval_vocab, eval_idf = fit_tfidf(text for text, _ in train_rows)
    X_train = [vectorize(text, eval_vocab, eval_idf) for text, _ in train_rows]
    y_train = [label_to_index[label] for _, label in train_rows]
    X_val = [vectorize(text, eval_vocab, eval_idf) for text, _ in validation_rows]
    y_val = [label_to_index[label] for _, label in validation_rows]
    X_test = [vectorize(text, eval_vocab, eval_idf) for text, _ in test_rows]
    y_test = [label_to_index[label] for _, label in test_rows]

    print(
        f"\nSplit: train={len(train_rows)}, validation={len(validation_rows)}, "
        f"test={len(test_rows)} | eval vocabulary={len(eval_vocab)}"
    )

    eval_weights, eval_bias, best_epoch = train_model(
        X_train, y_train, len(eval_vocab), len(classes),
        validation=(X_val, y_val),
    )

    validation_metrics = metric_report(
        X_val, y_val, eval_weights, eval_bias, classes
    )
    test_metrics = metric_report(
        X_test, y_test, eval_weights, eval_bias, classes
    )

    print("\n--- Held-out evaluation ---")
    print(f"Validation accuracy: {validation_metrics['accuracy']:.3f}")
    print(f"Validation macro-F1: {validation_metrics['macroF1']:.3f}")
    print(f"Test accuracy:       {test_metrics['accuracy']:.3f}")
    print(f"Test macro-F1:        {test_metrics['macroF1']:.3f}")
    print("\nPer-intent test metrics:")
    for label, metrics in test_metrics["perClass"].items():
        print(
            f"  {label:22s} P={metrics['precision']:.3f} "
            f"R={metrics['recall']:.3f} F1={metrics['f1']:.3f} "
            f"n={metrics['support']}"
        )

    print("\nConfusion matrix (rows=actual, columns=predicted):")
    print(" " * 22 + " ".join(f"{label[:8]:>8s}" for label in classes))
    for label, values in zip(classes, test_metrics["confusionMatrix"]):
        print(f"{label:22s}" + " ".join(f"{value:8d}" for value in values))

    # Production fit: refit preprocessing and model on every labelled example.
    full_vocab, full_idf = fit_tfidf(text for text, _ in rows)
    X_full = [vectorize(text, full_vocab, full_idf) for text, _ in rows]
    y_full = [label_to_index[label] for _, label in rows]

    final_weights, final_bias, _ = train_model(
        X_full, y_full, len(full_vocab), len(classes),
        validation=None,
        max_epochs=best_epoch,
    )

    artifact = {
        "metadata": {
            "modelName": "StudySpot Intent Classifier",
            "modelVersion": "2.0.0",
            "algorithm": "Multinomial Logistic Regression (Softmax)",
            "optimizer": "Mini-batch Adam",
            "featureExtraction": "Unicode word unigrams + bigrams, sublinear TF-IDF, smooth IDF, L2 normalization",
            "samples": len(rows),
            "classCounts": dict(counts),
            "vocabSize": len(full_vocab),
            "numClasses": len(classes),
            "epochsUsed": best_epoch,
            "seed": SEED,
            "holdoutAccuracy": test_metrics["accuracy"],
            "holdoutMacroF1": test_metrics["macroF1"],
            "confidenceThreshold": CONFIDENCE_THRESHOLD,
            "marginThreshold": MARGIN_THRESHOLD,
            "tokenizerVersion": "unicode-word-ngram-v2",
            "evaluation": test_metrics,
        },
        "classes": classes,
        "vocabulary": full_vocab,
        "idf": [round(value, 7) for value in full_idf],
        "coef": [
            [round(value, 7) for value in row]
            for row in final_weights
        ],
        "intercept": [round(value, 7) for value in final_bias],
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    temp_path = OUT_PATH.with_suffix(".json.tmp")
    with temp_path.open("w", encoding="utf-8") as handle:
        json.dump(artifact, handle, separators=(",", ":"), ensure_ascii=False)
    temp_path.replace(OUT_PATH)

    size_kb = OUT_PATH.stat().st_size / 1024
    print(f"\nExported production model: {OUT_PATH}")
    print(f"Artifact size: {size_kb:.1f} KB")


if __name__ == "__main__":
    main()
