"""The added Siliana cohort is deterministic and safe to seed again."""
from backend.db import engine, one, rows
from backend.seed import seed
from .conftest import login


def test_siliana_synthetic_cohort_is_scoped_and_idempotent():
    with engine('admin').begin() as c:
        cohort = rows(c, """SELECT ca.id, ca.payload->>'stage' AS stage,
                   ca.payload->>'historicalDemo' AS historical,
                   ch.child_code, ca.centre_id
            FROM cases ca JOIN children ch ON ch.id=ca.child_id
            WHERE ca.id ~ '^CDIS-1[0-9]{3}$' ORDER BY ca.id""")
        assert len(cohort) == 100
        assert all(item['centre_id'] == 'siliana' for item in cohort)
        assert [sum(item['stage'] == str(stage) for item in cohort) for stage in range(1, 6)] == [20] * 5
        assert all(item['historical'] == 'true' for item in cohort if int(item['stage']) >= 4)
        assert all(item['child_code'].startswith('110') and len(item['child_code']) == 8 for item in cohort)
        assert one(c,"SELECT count(*) AS n FROM cases WHERE centre_id='siliana'")['n'] >= 133
        assert one(c,"""SELECT count(*) AS n FROM child_group_memberships
            WHERE group_id='group-siliana-synthetic-100' AND membership_status='ACTIVE'""")['n'] == 100
        assert not one(c,"""SELECT 1 FROM group_assignments
            WHERE group_id='group-siliana-synthetic-100' AND employee_id='p6'""")
        assert one(c,"SELECT count(*) AS n FROM document_versions WHERE id LIKE 'sub-siliana-%'")['n'] == 300
        assert [r['version'] for r in rows(c,"SELECT version FROM document_versions WHERE document_id='CDIS-1003-F12' ORDER BY version")] == [1, 2]
        assert one(c,"SELECT status FROM document_versions WHERE id='sub-siliana-1003-F12-v2'")['status'] == 'draft'
        case_count = one(c,"SELECT count(*) AS n FROM cases")['n']
        before = one(c,"SELECT count(*) AS n FROM document_versions")['n']
    seed()
    with engine('admin').begin() as c:
        assert one(c,"SELECT count(*) AS n FROM cases")['n'] == case_count
        assert one(c,"SELECT count(*) AS n FROM document_versions")['n'] == before
        assert one(c,"""SELECT count(*) AS n FROM child_group_memberships
            WHERE group_id='group-siliana-synthetic-100'""")['n'] == 100


def test_siliana_group_is_visible_only_to_authorized_professionals(client):
    login(client, 'p3')
    response = client.post('/api/v1/journeys/assigned/search',
        json={'group_id':'group-siliana-synthetic-100'})
    assert response.status_code == 200
    assert response.json()['count'] == 100
    assert len(response.json()['children']) == 100
    login(client, 'p6')
    assert client.post('/api/v1/journeys/assigned/search',
        json={'group_id':'group-siliana-synthetic-100'}).status_code == 404
    login(client, 'p1')
    identity = client.get('/api/v1/cases/CDIS-1003/identity', params={'view':'display'}).json()
    assert 'demo' not in identity['name']['fr'].casefold()
    folder = client.get('/api/v1/cases/CDIS-1003').json()
    assert folder['documents']
    assert all('d\u00e9mo' not in str(document['values'].get('childName','')).casefold()
        for document in folder['documents'])
