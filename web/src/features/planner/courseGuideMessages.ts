import type { Lang } from '../../i18n/lang'

const en = {
  intro: 'Tap a course to see what it needs first and what it leads to.',
  program: 'Program', STA: 'Statistics', CSC: 'Computer Science', MAT: 'Mathematics',
  electives: (n: number) => `Show ${n} elective ${n === 1 ? 'option' : 'options'}`,
  level: (level: string) => `${level}-level`,
  selected: 'Selected', before: 'Prerequisite', together: 'Corequisite', after: 'Later course',
  required: 'Required', choose: 'Choose from a pair', elective: 'Elective option', outside: 'Not on this map', done: 'Completed',
  needs: 'Take first', anyOf: 'Any one of:', needsText: 'This course has a combined condition. Read the calendar wording below.',
  noNeeds: 'No course has to come first.', with: 'Take before or in the same term',
  leads: 'Leads to', noLeads: 'No later course on this map names it.',
  leadsNote: 'Later courses may have other prerequisites too.',
  otherLeads: (n: number) => `${n} more in the UTSC calendar`,
  otherNeeds: (n: number) => `${n} more ${n === 1 ? 'course is' : 'courses are'} accepted`,
  credits: (n: string) => `At least ${n} credits first.`,
  wording: 'Calendar wording', add: 'Add to plan', calendar: 'UTSC calendar',
  source: (year: string) => `Requirements and prerequisites: UTSC Academic Calendar ${year}.`,
  scope: 'Writing courses, open electives and courses at other campuses are not shown. Check Degree Explorer before you enrol.',
  official: 'Full program requirements',
}
type Messages = typeof en

const zh: Messages = {
  intro: '点一门课，看它要先修什么、修完能接着修什么。',
  program: '专业方向', STA: '统计学', CSC: '计算机科学', MAT: '数学',
  electives: n => `显示 ${n} 门可选课`,
  level: level => `${level} 级`,
  selected: '已选', before: '先修', together: '共修', after: '后续',
  required: '必修', choose: '二选一', elective: '可选课', outside: '不在这张图里', done: '已修',
  needs: '要先修', anyOf: '以下任选一门：', needsText: '这门课的条件是组合式的，请看下方校历原文。',
  noNeeds: '没有必须先修的课。', with: '同一学期或更早修',
  leads: '修完能接着修', noLeads: '这张图里没有以它为先修的课。',
  leadsNote: '后续课程可能还有其他先修要求。',
  otherLeads: n => `校历中还有 ${n} 门`,
  otherNeeds: n => `另有 ${n} 门也可以`,
  credits: n => `需先修满 ${n} 学分。`,
  wording: '校历原文', add: '加入排课', calendar: 'UTSC 校历',
  source: year => `专业要求和先修关系来自 UTSC ${year} 校历。`,
  scope: '写作课、任意选修课和其他校区的课没有列出。选课前请在 Degree Explorer 核对。',
  official: '完整专业要求',
}

const fr: Messages = {
  intro: 'Touchez un cours pour voir ses préalables et les cours qu’il ouvre.',
  program: 'Programme', STA: 'Statistique', CSC: 'Informatique', MAT: 'Mathématiques',
  electives: n => `Afficher ${n} cours au choix`,
  level: level => `Niveau ${level}`,
  selected: 'Choisi', before: 'Préalable', together: 'Associé', after: 'Suite',
  required: 'Obligatoire', choose: 'Un cours sur deux', elective: 'Cours au choix', outside: 'Hors de cette carte', done: 'Réussi',
  needs: 'À suivre avant', anyOf: 'Un cours parmi :', needsText: 'Les conditions sont combinées. Lisez le texte de l’annuaire ci-dessous.',
  noNeeds: 'Aucun cours préalable.', with: 'Avant ou pendant le même trimestre',
  leads: 'Permet ensuite', noLeads: 'Aucun cours de cette carte ne l’exige.',
  leadsNote: 'Les cours suivants peuvent avoir d’autres préalables.',
  otherLeads: n => `${n} autres dans l’annuaire de l’UTSC`,
  otherNeeds: n => `${n} autres cours acceptés`,
  credits: n => `Au moins ${n} crédits auparavant.`,
  wording: 'Texte de l’annuaire', add: 'Ajouter au plan', calendar: 'Annuaire de l’UTSC',
  source: year => `Exigences et préalables : annuaire de l’UTSC ${year}.`,
  scope: 'Les cours de rédaction, les options libres et les cours d’autres campus ne figurent pas ici. Vérifiez dans Degree Explorer avant l’inscription.',
  official: 'Exigences complètes du programme',
}

export default { en, zh, fr } satisfies Record<Lang, Messages>
