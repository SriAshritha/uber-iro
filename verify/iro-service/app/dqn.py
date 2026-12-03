"""Deep Q-Network that chooses among K candidate routes (PathSelectionDQN)."""
from __future__ import annotations

import random
from collections import deque

import numpy as np
import torch
import torch.nn as nn

K = 4                       # number of candidate routes (= number of actions)
PER_CAND = 7                # features per candidate route
GLOBAL = 5                  # shared context features
STATE_DIM = GLOBAL + K * PER_CAND


class QNet(nn.Module):
    """3 fully-connected layers [256, 128, 64] + ReLU + Dropout(0.2), then a Q-value per route."""

    def __init__(self, d_in=STATE_DIM, n_actions=K):
        super().__init__()
        dims, layers, d = (256, 128, 64), [], d_in
        for h in dims:
            layers += [nn.Linear(d, h), nn.ReLU(), nn.Dropout(0.2)]
            d = h
        layers.append(nn.Linear(d, n_actions))
        self.net = nn.Sequential(*layers)

    def forward(self, x):
        return self.net(x)


class DQNAgent:
    def __init__(self, lr=1e-3, gamma=0.99, buffer=10_000, batch=32, target_every=100,
                 eps_start=1.0, eps_min=0.01, eps_decay=0.9985, seed=0):
        torch.manual_seed(seed)
        random.seed(seed)
        self.q, self.target = QNet(), QNet()
        self.target.load_state_dict(self.q.state_dict())
        self.opt = torch.optim.Adam(self.q.parameters(), lr=lr)
        self.buf = deque(maxlen=buffer)
        self.gamma, self.batch, self.target_every = gamma, batch, target_every
        self.eps, self.eps_min, self.eps_decay = eps_start, eps_min, eps_decay
        self.steps, self.losses = 0, []

    def act(self, state, mask, greedy=False) -> int:
        valid = np.flatnonzero(mask)
        if not greedy and random.random() < self.eps:
            return int(random.choice(valid))
        return self.greedy(state, mask)

    def greedy(self, state, mask) -> int:
        self.q.eval()
        with torch.no_grad():
            q = self.q(torch.from_numpy(state).float().unsqueeze(0))[0].numpy()
        q = np.where(mask, q, -1e9)
        return int(np.argmax(q))

    def remember(self, s, a, r, s2, done):
        self.buf.append((s, a, r, s2, float(done)))

    def learn(self):
        if len(self.buf) < self.batch:
            return None
        s, a, r, s2, d = zip(*random.sample(self.buf, self.batch))
        s, s2 = torch.tensor(np.array(s)).float(), torch.tensor(np.array(s2)).float()
        a, r, d = torch.tensor(a), torch.tensor(r).float(), torch.tensor(d).float()
        self.q.train()
        q = self.q(s).gather(1, a[:, None])[:, 0]
        with torch.no_grad():                                   # Bellman target
            y = r + self.gamma * (1 - d) * self.target(s2).max(1).values
        loss = nn.functional.mse_loss(q, y)
        self.opt.zero_grad()
        loss.backward()
        nn.utils.clip_grad_norm_(self.q.parameters(), 1.0)
        self.opt.step()
        self.steps += 1
        if self.steps % self.target_every == 0:
            self.target.load_state_dict(self.q.state_dict())
        self.eps = max(self.eps_min, self.eps * self.eps_decay)
        self.losses.append(loss.item())
        return loss.item()
