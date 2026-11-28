"""Scoped PDF exports. The renderer receives aggregate values only."""
from datetime import date, datetime
from pathlib import Path
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Request, Response
from fpdf import FPDF

from ..events import audit
from . import administration_context, check_scope
from .routes import CentreFilter, GovernorateFilter
from .statistics import Period, statistics

router = APIRouter(prefix='/api/v1/admin')
FONT = Path(__file__).with_name('fonts') / 'IBMPlexSansArabic-Regular.ttf'
INK = (19, 48, 53)
TEAL = (0, 120, 111)
MUTED = (74, 100, 105)
LINE = (217, 233, 230)
LABELS = {
    'title': ('التقرير الإحصائي', 'Rapport statistique'),
    'regional': ('إدارة جهوية', 'Administration régionale'),
    'national': ('إدارة وطنية', 'Administration nationale'),
    'scope': ('المراكز المشمولة', 'Centres couverts'),
    'period': ('الفترة', 'Période'),
    'generated': ('تاريخ الإصدار', 'Date de génération'),
    'weekly': ('أسبوعية', 'Hebdomadaire'),
    'monthly': ('شهرية', 'Mensuelle'),
    'quarterly': ('ثلاثية', 'Trimestrielle'),
    'annual': ('سنوية', 'Annuelle'),
    'custom': ('مخصصة', 'Personnalisée'),
    'summary': ('المؤشرات', 'Indicateurs'),
    'centres': ('المراكز النشطة', 'Centres actifs'),
    'registered': ('الملفات المفتوحة خلال الفترة', 'Dossiers ouverts sur la période'),
    'active': ('الملفات النشطة', 'Dossiers actifs'),
    'activities': ('الحصص المنجزة', 'Séances réalisées'),
    'assessments': ('التقييمات الأولية المسجلة', 'Évaluations initiales enregistrées'),
    'pending_actions': ('الملفات في انتظار إجراء', 'Dossiers en attente d’une action'),
    'present': ('الحضور المسجل', 'Présences enregistrées'),
    'absent': ('الغياب المسجل', 'Absences enregistrées'),
    'excused': ('الغياب المبرر', 'Absences excusées'),
    'complete_documents': ('الوثائق المكتملة أو المعتمدة', 'Documents complétés ou validés'),
    'recorded_documents': ('الوثائق المسجلة', 'Documents enregistrés'),
    'stages': ('توزيع الملفات حسب المرحلة', 'Répartition des dossiers par étape'),
    'stage_1': ('التسجيل', 'Enregistrement'),
    'stage_2': ('التقييم الأولي', 'Évaluation initiale'),
    'stage_3': ('التأهيل والمرافقة', 'Réhabilitation et accompagnement'),
    'stage_4': ('تقييم المسار', 'Évaluation du parcours'),
    'stage_5': ('التوجيه والإدماج', 'Orientation et intégration'),
    'comparison': ('المقارنة حسب المركز', 'Comparaison par centre'),
    'methods': ('طريقة الحساب', 'Méthode de calcul'),
}
METHOD_NOTES = (
    ('تستند التسجيلات والحصص المنجزة والتقييمات الأولية إلى تواريخها خلال الفترة.',
     'Les ouvertures, les séances réalisées et les évaluations initiales sont comptées à leur date sur la période.'),
    ('تستند المراحل والملفات النشطة إلى الوضع الحالي للملفات المفتوحة حتى نهاية الفترة.',
     'Les étapes et dossiers actifs reflètent le statut actuel des dossiers ouverts avant la fin de période.'),
    ('تُحسب المشاركة في الحصص المنجزة حسب الحالة المسجلة وتُحسب الوثيقة مرة واحدة وفق آخر نسخة خلال الفترة.',
     'Les présences sont comptées par participation à une séance réalisée. Chaque document compte selon sa dernière version enregistrée sur la période.'),
    ('تشير الشرطة إلى خلية محجوبة لحماية السرية. التقرير مخصص للتجربة المحلية.',
     'Le tiret signale une cellule masquée pour préserver la confidentialité. Ce rapport concerne la démonstration locale.'),
)


def render_report(report, centres, language, generated):
    arabic = language == 'ar'
    index = 0 if arabic else 1
    direction = 'R' if arabic else 'L'
    number_alignment = 'L' if arabic else 'R'
    pdf = FPDF()
    pdf.set_margins(16, 14, 16)
    pdf.set_auto_page_break(True, margin=15)
    pdf.add_font('Plex', fname=FONT)
    pdf.set_text_shaping(True)
    pdf.set_lang(language)
    pdf.set_title('MASAR | ' + LABELS['title'][index])
    pdf.add_page()

    def line(value, size=10, height=6, color=INK):
        pdf.set_font('Plex', size=size)
        pdf.set_text_color(*color)
        pdf.multi_cell(w=pdf.epw, h=height, text=value, align=direction, new_x='LMARGIN', new_y='NEXT')

    def heading(key):
        pdf.ln(3)
        line(LABELS[key][index], size=13, height=8, color=TEAL)

    def row(title, value):
        if pdf.will_page_break(7):
            pdf.add_page()
        pdf.set_font('Plex', size=10)
        pdf.set_text_color(*INK)
        pdf.set_draw_color(*LINE)
        number = '-' if value is None else str(value)
        if arabic:
            pdf.cell(w=36, h=7, text=number, border='B', align=number_alignment)
            pdf.cell(w=pdf.epw-36, h=7, text=title, border='B', align=direction, new_x='LMARGIN', new_y='NEXT')
        else:
            pdf.cell(w=pdf.epw-36, h=7, text=title, border='B', align=direction)
            pdf.cell(w=36, h=7, text=number, border='B', align=number_alignment, new_x='LMARGIN', new_y='NEXT')

    line('MASAR', size=22, height=12, color=TEAL)
    line(LABELS['title'][index], size=19, height=11)
    line(LABELS[report['level']][index], size=11, color=MUTED)
    named_centres = {centre['id']: centre['name'][language] for centre in centres}
    line(LABELS['scope'][index]+'  '+', '.join(named_centres.values()), color=MUTED)
    period = report['period']
    span = f"{period['start']} / {period['end']}"
    timestamp = f'{generated:%Y-%m-%d %H:%M} (UTC+01:00)'
    if arabic:
        span = '\u2066'+span+'\u2069'
        timestamp = '\u2066'+timestamp+'\u2069'
    line(f"{LABELS['period'][index]}  {LABELS[period['kind']][index]}  {span}", color=MUTED)
    line(f"{LABELS['generated'][index]}  {timestamp}", color=MUTED)
    heading('summary')
    for key in ('centres','registered','active','activities','assessments','pending_actions','present','absent','excused','complete_documents','recorded_documents'):
        row(LABELS[key][index], report['totals'].get(key))

    if pdf.will_page_break(58):
        pdf.add_page()
    heading('stages')
    maximum = max((entry.get('count') or 0 for entry in report['stages']), default=0) or 1
    for entry in report['stages']:
        count = entry.get('count')
        line(f"{LABELS[f'stage_{entry['stage']}'][index]}   {count if count is not None else '-'}")
        if count:
            width = pdf.epw * count / maximum
            x = pdf.w - pdf.r_margin - width if arabic else pdf.l_margin
            pdf.set_fill_color(*TEAL)
            pdf.rect(x, pdf.get_y(), width, 2.4, style='F')
        pdf.ln(3)
    if report['centres']:
        heading('comparison')
        for centre in report['centres']:
            count = centre.get('registered')
            row(named_centres.get(centre['centre_id'],centre['centre_id']), count)
    heading('methods')
    for note in METHOD_NOTES:
        line(note[index], size=9, height=5, color=MUTED)
        pdf.ln(1)
    return bytes(pdf.output())


@router.get('/reports/statistics.pdf')
def export_statistics(request: Request, governorate_id: GovernorateFilter=None, centre_id: CentreFilter=None,
                      start: date | None=None, end: date | None=None, period: Period='monthly',
                      language: Literal['ar','fr']='ar'):
    with administration_context(request) as (connection, employee):
        report = statistics(connection, employee, start=start, end=end, period=period,
                            governorate_id=governorate_id, centre_id=centre_id)
        selected = check_scope(connection, employee, governorate_id, centre_id)
        centres = [row for row in selected['centres']
                   if (not governorate_id or row['governorate_id'] == governorate_id)
                   and (not centre_id or row['id'] == centre_id)]
        generated = datetime.now(ZoneInfo('Africa/Tunis'))
        pdf = render_report(report, centres, language, generated)
        audit(connection, employee.employee_id, 'administration.report.export', 'administrative_scope',
              level=report['level'], governorate=governorate_id, centre=centre_id,
              start=report['period']['start'].isoformat(), end=report['period']['end'].isoformat())
    return Response(pdf, media_type='application/pdf', headers={
        'Content-Disposition': f'attachment; filename="masar-statistiques-{language}-{generated:%Y-%m-%d}.pdf"',
        'Cache-Control': 'no-store',
    })
