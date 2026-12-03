"""Hidden Markov Model that smooths per-segment traffic-state predictions along a route."""
from __future__ import annotations

import numpy as np


class TrafficHMM:
    """3 hidden states (low / medium / high). Transition matrix A[i, j] = P(next segment j | this i)
    is learned from simulated/observed neighbouring road segments. The neural network's softmax
    output is used as a (prior-corrected) emission likelihood."""

    def __init__(self, A: np.ndarray, pi: np.ndarray):
        self.A, self.pi = A, pi

    @staticmethod
    def estimate(states: np.ndarray, pairs: np.ndarray, n_states: int = 3):
        """states: (n_snapshots, E) true state per edge; pairs: (m, 2) consecutive edge ids."""
        C = np.ones((n_states, n_states))  # Laplace smoothing
        for s in states:
            np.add.at(C, (s[pairs[:, 0]], s[pairs[:, 1]]), 1)
        A = C / C.sum(1, keepdims=True)
        pi = np.bincount(states.ravel(), minlength=n_states) + 1.0
        return TrafficHMM(A, pi / pi.sum())

    def smooth(self, probs: np.ndarray) -> np.ndarray:
        """Forward-backward smoothing. probs: (T, 3) NN posteriors -> (T, 3) smoothed posteriors."""
        T = len(probs)
        if T == 1:
            return probs.copy()
        B = probs / self.pi
        B = B / B.sum(1, keepdims=True)
        alpha, beta, c = np.zeros_like(B), np.ones_like(B), np.zeros(T)
        a = self.pi * B[0]
        c[0] = a.sum()
        alpha[0] = a / c[0]
        for t in range(1, T):
            a = (alpha[t - 1] @ self.A) * B[t]
            c[t] = a.sum()
            alpha[t] = a / c[t]
        for t in range(T - 2, -1, -1):
            beta[t] = (self.A @ (B[t + 1] * beta[t + 1])) / c[t + 1]
        post = alpha * beta
        return post / post.sum(1, keepdims=True)
