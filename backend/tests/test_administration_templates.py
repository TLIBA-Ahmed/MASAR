import json

from backend.administration.templates import TemplateDefinition
from backend.config import ROOT
from backend.db import one, transaction

from .conftest import login


def label(ar,fr):
    return {'ar':ar,'fr':fr}


def definition(key, *, sourced=True):
    field = {'key':key,'label':label('سؤال اختباري','Question de démonstration'),'type':'text'}
    if sourced:
        field.update(sourceReference='IMG_1006.JPG',justification='Reprise du libellé de la référence du CDIS.')
    return {
        'title':label('تعريف تجريبي','Définition de démonstration'), 'role':'educator','stages':[2],
        'reference':['IMG_1006.JPG'], 'sections':[{'id':'assessment','title':label('تقييم','Évaluation'),'fields':[field]}],
    }


def submit(client, values, *, version, status='draft'):
    return client.post('/api/v1/forms',json={
        'caseId':'CDIS-024','formId':'F24','values':values,'status':status,'language':'fr','definitionVersion':version,
    })


def test_existing_form_definitions_can_open_in_the_template_editor():
    bundle = json.loads((ROOT/'database/seed_data/demo.json').read_text(encoding='utf-8'))
    for definition in bundle['forms']:
        assert TemplateDefinition.model_validate(definition).model_dump(exclude_none=True) == definition


def test_template_publish_archive_restore_and_pin_case_draft(client):
    login(client,'demo-regional-admin')
    catalogue = client.get('/api/v1/admin/templates')
    assert catalogue.status_code == 200,catalogue.text
    assert {f['form_id'] for f in catalogue.json()['templates'] if f['is_current']} >= {f'F{i:02}' for i in range(1,23)}
    create = '/api/v1/admin/templates'
    reason = {'reason':'Proposition de démonstration documentée.'}
    without_source = client.post(create,json={**reason,'form_id':'F24','category':'educational','definition':definition('original',sourced=False)})
    assert without_source.status_code == 422,without_source.text
    draft = client.post(create,json={**reason,'form_id':'F24','category':'educational','definition':definition('original')})
    assert draft.status_code == 201,draft.text
    assert draft.json()['version'] == 1 and draft.json()['status'] == 'draft'
    path = '/api/v1/admin/templates/F24/1'
    edit = client.patch(path,json={**reason,'definition':definition('original'),'expected_updated_at':draft.json()['updated_at']})
    assert edit.status_code == 200,edit.text
    stale = client.patch(path,json={**reason,'definition':definition('original'),'expected_updated_at':draft.json()['updated_at']})
    assert stale.status_code == 409,stale.text
    assert client.post(path+'/publish',json=reason).status_code == 404
    login(client,'p3')
    assert submit(client,{'original':'Brouillon non publié'},version=1).status_code == 404
    login(client,'demo-national-admin')
    published = client.post(path+'/publish',json=reason)
    assert published.status_code == 200,published.text
    assert published.json()['is_current'] is True
    login(client,'p3')
    first = submit(client,{'original':'Brouillon de la version initiale'},version=1)
    assert first.status_code == 200,first.text
    login(client,'demo-national-admin')
    second_definition = client.post(create,json={**reason,'form_id':'F24','definition':definition('revised')})
    assert second_definition.status_code == 201,second_definition.text
    second_version = '/api/v1/admin/templates/F24/2'
    published = client.post(second_version+'/publish',json=reason)
    assert published.status_code == 200,published.text
    login(client,'p3')
    assert submit(client,{'revised':'Mauvaise définition pour ce brouillon'},version=2).status_code == 409
    done = submit(client,{'original':'Réponse conservée sous sa définition initiale'},version=1,status='completed')
    assert done.status_code == 200,done.text
    assert done.json()['id'] == first.json()['id'] and done.json()['definitionVersion'] == 1
    new = submit(client,{'revised':'Nouvelle contribution selon la définition suivante'},version=2,status='completed')
    assert new.status_code == 200,new.text
    assert new.json()['definitionVersion'] == 2
    workspace = client.get('/api/v1/workspace').json()['backend']['formCatalogue']
    retained = {row['definition']['version']:row for row in workspace if row['definition']['id']=='F24'}
    assert retained[1]['definition']['sections'][0]['fields'][0]['key'] == 'original'
    assert retained[2]['current'] is True
    login(client,'demo-national-admin')
    archived = client.post(second_version+'/archive',json=reason)
    assert archived.status_code == 200,archived.text
    assert archived.json()['status'] == 'archived' and archived.json()['is_current'] is False
    restored = client.post(second_version+'/restore',json=reason)
    assert restored.status_code == 200,restored.text
    assert restored.json()['version'] == 3 and restored.json()['status'] == 'draft'
    login(client,'p3')
    assert submit(client,{'revised':'Archivage respecté'},version=2).status_code == 409
    with transaction('p3','forms.read') as connection:
        assert one(connection,"SELECT COUNT(*) AS visible FROM form_definition_versions WHERE form_id='F24'")['visible'] == 2
