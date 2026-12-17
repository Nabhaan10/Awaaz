import numpy as np
import pytest

from engine import compute_priority, l2_normalize_vector, route_embedding, build_department_centroids
from seed_data import DEPARTMENTS


@pytest.mark.parametrize("n,p", [(1, "Low"), (2, "Low"), (3, "Medium"), (4, "Medium"),
                                 (5, "High"), (7, "High"), (8, "Critical"), (20, "Critical")])
def test_priority_tiers(n, p):
    assert compute_priority(n) == p


def test_six_departments_with_prototypes():
    assert len(DEPARTMENTS) == 6
    assert all(5 <= len(d["prototypes"]) <= 6 for d in DEPARTMENTS)


def test_centroids_unit_norm_and_routing_top2():
    depts = [dict(d) for d in DEPARTMENTS]
    c = build_department_centroids(depts)
    assert c.shape[0] == 6 and np.allclose(np.linalg.norm(c, axis=1), 1, atol=1e-5)
    vec = l2_normalize_vector(c[2] * 0.9 + c[3] * 0.1)
    _id, _name, score, _rev, ranked, runners = route_embedding(vec, c, depts)
    assert _id == depts[2]["id"] and len(runners) == 2 and len(ranked) == 6
    assert ranked[0].score >= ranked[1].score >= ranked[2].score
