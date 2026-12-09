import type { Case, Child, FormSubmission } from '../../types';
import { addDays } from '../../utils/date';

/** Extra fictional form evidence for the 100-child Siliana demonstration cohort. */
export function expandedSilianaForms(cases: Case[], children: Child[], demoDate: string): FormSubmission[] {
  const byId = new Map(children.map((child) => [child.id, child]));
  return cases.filter((c) => /^CDIS-1\d{3}$/.test(c.id)).flatMap((c) => {
    const child = byId.get(c.childId)!;
    const number = Number(c.id.slice(5));
    const activity = ['le dessin collectif', 'les jeux moteurs', 'la lecture partagée', 'les travaux manuels'][number % 4];
    const context = `Exemple synthétique pour le dossier ${c.id} au CDIS de Siliana. `;
    const identity = { childName: child.name.ar, birthDate: child.birthDate };
    const draft = (formId: 'F01' | 'F08' | 'F12' | 'F13', values: FormSubmission['values']): FormSubmission => {
      const expandedVersion = c.stage >= 3;
      const version = expandedVersion ? 2 : 1;
      return {
        id: `sub-siliana-${number}-${formId}-v${version}`,
        caseId: c.id,
        formId,
        values: { ...identity, ...values },
        status: expandedVersion ? 'draft' : 'validated',
        date: `${expandedVersion ? demoDate : addDays(c.openedAt, formId === 'F08' ? 4 : 0)}T10:00:00`,
        authorId: formId === 'F01' ? 'p1' : formId === 'F08' || formId === 'F12' ? 'p2' : 'p3',
        version,
        definitionVersion: 1,
      };
    };
    const forms: FormSubmission[] = [draft('F01', {
      birthplace: child.birthplace,
      address: child.address,
      phone: child.phone,
      education: child.education,
      school: child.school,
      father: child.father,
      mother: child.mother,
      referral: 'Orientation fictive depuis une structure éducative de démonstration.',
      situation: `${context}Une rencontre d'accueil a présenté les activités du centre et recueilli les préférences exprimées pour ${activity}.`,
      outsideTime: 'Temps libre décrit uniquement pour la simulation ; aucun lieu réel renseigné.',
      notes: `${context}La famille fictive souhaite connaître les activités proposées. Les informations restent à confirmer dans un vrai entretien professionnel.`,
      professional: 'Équipe sociale fictive du CDIS de Siliana',
      date: c.openedAt,
    })];
    if (c.stage >= 2) forms.push(draft('F08', {
      summary: `${context}Observation documentaire fictive : participation à ${activity}, préférence pour des consignes courtes et possibilité de choisir son rôle. Aucune conclusion clinique ni cotation de risque.`,
      professional: 'Équipe pluridisciplinaire fictive du CDIS de Siliana',
      date: addDays(c.openedAt, 4),
    }));
    if (c.stage >= 3) {
      forms.push(draft('F12', {
        familySituation: `${context}La famille fictive est invitée à participer aux échanges sur les objectifs éducatifs ; aucune donnée familiale réelle n'est utilisée.`,
        education: child.education,
        healthHistory: 'Aucune information médicale n’est renseignée dans cet exemple synthétique.',
        peers: `Lors de ${activity}, une coopération en petit groupe est proposée comme support d'observation.`,
        adults: 'Les consignes sont reformulées par un professionnel fictif et vérifiées avec l’enfant.',
        group: 'La participation au groupe reste volontaire et peut être adaptée au rythme exprimé.',
        strengths: 'Intérêt exprimé pour une activité créative ou collective ; observation fictive à confirmer.',
        difficulties: 'Besoin d’un temps de préparation avant une prise de parole en groupe, dans ce scénario fictif.',
        recommendations: 'Proposer un choix entre deux activités, recueillir le retour de l’enfant et réexaminer les objectifs avec le professionnel.',
        professional: 'Psychologue fictive du CDIS de Siliana',
        date: demoDate,
      }));
      forms.push(draft('F13', {
        admission: c.openedAt,
        projectDate: demoDate,
        year: demoDate.slice(0, 4),
        initialSynthesis: `${context}Synthèse manuelle fictive fondée sur les formulaires d'accueil et d'observation ; aucune décision automatisée.`,
        goals: 'Soutenir l’expression, la coopération et le choix d’activités selon les objectifs confirmés du dossier.',
        months: 6,
        finalSynthesis: 'Bilan futur non renseigné ; la progression documentaire ne mesure pas la valeur de l’enfant.',
        proposals: `Prévoir ${activity} comme activité possible, puis recueillir un retour professionnel et celui de l’enfant avant toute planification.`,
      }));
    }
    return forms;
  });
}
