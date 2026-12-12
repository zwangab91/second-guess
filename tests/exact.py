"""Exact answers for the curated daily bank, computed independently of the game code.
Everything here is exact rational arithmetic (fractions) or exact enumeration/DP.
Output: JSON {id: probability_in_percent} consumed by the Node cross-check."""
from fractions import Fraction as F
from math import comb, factorial, pi, exp
import json, itertools

A = {}

def binom_pmf(n, k, p):
    return comb(n, k) * p**k * (1 - p)**(n - k)

def binom_ge(n, k, p):
    return sum(binom_pmf(n, j, p) for j in range(k, n + 1))

def no_collision(n, d):
    r = F(1)
    for i in range(n):
        r *= F(d - i, d)
    return r

def run_at_least(n, k, p):
    """P(at least one run of >= k successes in n Bernoulli(p) trials), exact DP."""
    q = 1 - p
    # state: current run length 0..k-1 ; absorbing = reached k
    state = [F(0)] * k
    state[0] = F(1)
    done = F(0)
    for _ in range(n):
        new = [F(0)] * k
        for r, pr in enumerate(state):
            if pr == 0:
                continue
            new[0] += pr * q
            if r + 1 == k:
                done += pr * p
            else:
                new[r + 1] += pr * p
        state = new
    return done

def run_either_at_least(n, k):
    """P(run of >= k identical outcomes (heads or tails) in n fair flips)."""
    # state: current run length 1..k-1 after first flip
    state = [F(0)] * k
    state[1] = F(1)
    done = F(0)
    for _ in range(n - 1):
        new = [F(0)] * k
        for r in range(1, k):
            pr = state[r]
            if pr == 0:
                continue
            new[1] += pr / 2          # switch side
            if r + 1 == k:
                done += pr / 2
            else:
                new[r + 1] += pr / 2  # extend
        state = new
    return done

# 1 deck neighbours: P(some adjacent pair of equal rank) in a shuffled 52-card deck
def no_adjacent_equal(mults):
    """Number of arrangements of a multiset (letters with multiplicities) with no two
    equal letters adjacent, via the block-polynomial method:
    p_n(x) = sum_{k=1..n} (-1)^(n-k) C(n-1,k-1) x^k / k!, product over letters, x^m -> m!"""
    poly = {0: F(1)}
    for n in mults:
        pn = {k: F((-1) ** (n - k) * comb(n - 1, k - 1), factorial(k)) for k in range(1, n + 1)}
        nxt = {}
        for a, ca in poly.items():
            for b, cb in pn.items():
                nxt[a + b] = nxt.get(a + b, 0) + ca * cb
        poly = nxt
    return sum(c * factorial(m) for m, c in poly.items())

# sanity check of the method on a tiny case by brute force: AABBC
def brute(mults):
    letters = []
    for i, m in enumerate(mults):
        letters += [i] * m
    seen = set(itertools.permutations(letters))
    return sum(1 for w in seen if all(w[i] != w[i + 1] for i in range(len(w) - 1)))
assert no_adjacent_equal([2, 2, 1]) == brute([2, 2, 1])
assert no_adjacent_equal([3, 2, 2]) == brute([3, 2, 2])
assert no_adjacent_equal([2, 2, 2, 2]) == brute([2, 2, 2, 2])

total = F(factorial(52), factorial(4) ** 13)
A['deck-neighbors'] = 1 - F(no_adjacent_equal([4] * 13)) / total

# 2 last seat: 100 passengers
A['last-seat'] = F(1, 2)

# 3 loot box
A['loot-box'] = 1 - F(99, 100) ** 100

# 4 class birthday (30)
A['class-birthday'] = 1 - no_collision(30, 365)

# 5 your birthday among 50 other guests
A['your-birthday'] = 1 - F(364, 365) ** 50

# 6 four-door Monty: switch to a random one of the two remaining closed doors
A['four-doors'] = F(3, 4) * F(1, 2)

# 7 medical test
A['medical-test'] = (F(1, 100) * F(95, 100)) / (F(1, 100) * F(95, 100) + F(99, 100) * F(5, 100))

# 8 cab
A['cab-witness'] = (F(15, 100) * F(80, 100)) / (F(15, 100) * F(80, 100) + F(85, 100) * F(20, 100))

# 9 two kids
A['two-kids'] = F(1, 3)

# 10 coupon: complete set of 6 within 12 boxes
A['cereal-toys'] = sum((-1) ** k * comb(6, k) * F(6 - k, 6) ** 12 for k in range(0, 7))

# 11 de Mere
A['one-six'] = 1 - F(5, 6) ** 4
A['double-six'] = 1 - F(35, 36) ** 24

# 12 streak: >=4 heads in a row within 20 flips
A['four-heads'] = run_at_least(20, 4, F(1, 2))

# 13 run of 6+ identical in 100 flips
A['long-streak'] = run_either_at_least(100, 6)

# 14 poker: at least a pair of ranks in 5 cards
A['five-cards-pair'] = 1 - F(comb(13, 5) * 4 ** 5, comb(52, 5))

# 15 ace in first 10 cards
A['early-ace'] = 1 - F(comb(48, 10), comb(52, 10))

# 16 best of 7 at 60%
p = F(6, 10)
A['best-of-seven'] = sum(comb(3 + k, k) * p ** 4 * (1 - p) ** k for k in range(4))

# 17 game seven
A['game-seven'] = F(comb(6, 3), 2 ** 6)

# 18 tennis game at 55% points
def tennis(p):
    q = 1 - p
    deuce = p * p / (1 - 2 * p * q)
    return p ** 4 * (1 + 4 * q + 10 * q * q) + 20 * p ** 3 * q ** 3 * deuce
A['tennis-game'] = tennis(F(55, 100))

# 19 ahead after 100 bets at 55%
A['hundred-bets'] = binom_ge(100, 51, F(55, 100))

# 20 overbetting: 60% coin, bet half each time, 20 flips, end with less than start
# wealth multiplier 1.5^k * 0.5^(20-k) < 1
import math
kmax = max(k for k in range(21) if 1.5 ** k * 0.5 ** (20 - k) < 1)
A['bet-half'] = sum(binom_pmf(20, k, F(6, 10)) for k in range(0, kmax + 1))
A['_bet_half_kmax'] = F(kmax)

# 21 martingale: 20 cycles each succeeds unless 6 losses in a row
A['doubling-up'] = F(63, 64) ** 20

# 22 gambler's ruin: start 10, target 20, p=.45
def ruin(a, b, p):
    if p == F(1, 2):
        return F(a, b)
    r = (1 - p) / p
    return (1 - r ** a) / (1 - r ** b)
A['double-or-bust'] = ruin(10, 20, F(45, 100))

# 23 sleepwalker
A['sleepwalker'] = F(comb(10, 5), 2 ** 10)

# 24 straws
A['short-straw'] = F(1, 5)

# 26 secret santa: at least one fixed point among 10
def derangements(n):
    d = [1, 0]
    for i in range(2, n + 1):
        d.append((i - 1) * (d[i - 1] + d[i - 2]))
    return d[n]
A['secret-santa'] = 1 - F(derangements(10), factorial(10))

# 27 PIN repeated digit
A['pin-repeat'] = 1 - no_collision(4, 10)

# 28 playlist: 10 songs, 3 by same artist, at least two adjacent
A['shuffle-play'] = 1 - F(comb(8, 3), comb(10, 3))

# 29 elevator: 5 people 10 floors all different
A['elevator'] = no_collision(5, 10)

# 30 flood
A['flood-zone'] = 1 - F(99, 100) ** 30

# 31 jury
A['three-judges'] = F(7, 10) ** 3 + 3 * F(7, 10) ** 2 * F(3, 10)

# 32 socks: 5 pairs, grab 4, at least one pair
A['sock-drawer'] = 1 - F(comb(5, 4) * 2 ** 4, comb(10, 4))

# 33 exam
A['guess-the-quiz'] = binom_ge(10, 7, F(1, 2))

# 34 overbook
A['overbooked'] = binom_ge(105, 101, F(95, 100))

# 35 stick triangle
A['spaghetti'] = F(1, 4)

# 36 meeting
A['cafe-meet'] = 1 - F(3, 4) ** 2

# 37 circle centre
A['circle-center'] = F(1, 4)

# 38 penney THH before HHT
A['pattern-race'] = F(3, 4)

# 40 prisoners
A['hundred-boxes'] = 1 - sum(F(1, k) for k in range(51, 101))

# 41 typos
A['typos'] = F(299, 300) ** 300

# 43 raffle
A['raffle'] = 1 - F(comb(90, 3), comb(100, 3))

# 44 four kids
A['four-kids'] = F(comb(4, 2), 16)

# 45 same flips
A['same-flips'] = F(1, 3)

# 46 chuck-a-luck
A['carnival-dice'] = 1 - F(5, 6) ** 3

# 47 flush draw
A['flush-draw'] = 1 - F(38 * 37, 47 * 46)

# 48 zodiac
A['zodiac'] = 1 - no_collision(5, 12)

# 49 weekday
A['weekday'] = 1 - no_collision(6, 7)

# 50 reliability
A['rocket'] = F(99, 100) ** 20

# 53 bus: P(wait > mean) for exponential = e^-1  (irrational; float)
A['bus-wait'] = exp(-1)

# 54 secretary n=10, skip 3
def secretary(n, r):
    # P(best chosen) with r skipped: sum over position j>r of best at j and best of first j-1 in first r
    return sum(F(1, n) * F(r, j - 1) for j in range(r + 1, n + 1))
A['ten-dates'] = secretary(10, 3)

# 55 exactly 50 heads in 100
A['fifty-fifty'] = F(comb(100, 50), 2 ** 100)

# 56 top/bottom same suit
A['top-and-bottom'] = F(12, 51)

# 57 all four aces in one half
A['four-aces'] = 2 * F(comb(26, 4), comb(52, 4))

# 61 four dice all different
A['four-dice'] = no_collision(4, 6)

# 63 free throws
A['ten-free-throws'] = F(8, 10) ** 10

# 64 batter
A['four-at-bats'] = 1 - F(7, 10) ** 4

# 65 rain: 3+ rainy days of 7 at 30%
A['rainy-week'] = binom_ge(7, 3, F(3, 10))

# 68 five cards same colour
A['all-one-color'] = 2 * F(comb(26, 5), comb(52, 5))

# 69 blackjack
A['blackjack'] = F(2 * 4 * 16, 52 * 51)

# buffon: needle length = line spacing
A['needle'] = 2 / pi

# two-envelope-free extras
# 100 coin flips: heads lead the whole way? (ballot) skip

# "at least 2 of 3 dice match" style: three dice, at least two the same
A['three-dice-match'] = 1 - no_collision(3, 6)

# coin: more heads than tails in 9 flips = 1/2 ; skip

# lottery-style: match at least 1 number when picking 6 of 49 against 6 drawn
A['lotto-one'] = 1 - F(comb(43, 6), comb(49, 6))

# roommates: 4 friends random birth month, at least 2 share
A['birth-month'] = 1 - no_collision(4, 12)

out = {}
for k, v in A.items():
    out[k] = float(v) * 100 if not k.startswith('_') else float(v)
print(json.dumps(out, indent=1))
