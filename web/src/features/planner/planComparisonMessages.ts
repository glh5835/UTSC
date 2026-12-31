const en = {
  title: 'Compare plans', back: 'Back to planner', edit: 'Edit', current: 'Current',
  choose: 'Number of plans to compare', pair: '2 plans', trio: '3 plans', change: 'Change plan in column {n}',
  switchPlan: 'View another plan', done: 'Back to comparison', course: 'Course details', notPlanned: 'Not scheduled',
  viewTopics: 'View topics', viewTools: 'View tools', tools: 'Tool sources', past: 'Previous and supplementary material',
  noTools: 'No specific tools recorded.', source: 'Coverage by planned course', only: 'Exclusive', shared: 'Shared by all',
  all: 'All', scope: 'Compared with the plans in the table.', noMatch: 'No matching topics.',
  rules: 'Prerequisites, corequisites, exclusions and credits', manual: 'Confirm personally', jump: 'Go to term', checksNote: 'Use the calendar to confirm your eligibility for these courses.',
  minimum: 'Create a second plan to compare your options.',
  overview: 'Overview', scheduled: 'Planned courses', review: 'Checks to review',
  credits: 'credits', topics: 'Topics', coverage: 'Topics and tools', calendar: 'Calendar',
  reported: 'Reported tools', noTags: 'No tags yet',
  coverageNote: 'Topics and tools come from planned courses. Tools may vary by term. Course tags do not establish proficiency.',
  compare: 'Terms and courses', different: 'Only differences', outside: 'Outside plan',
  same: 'Same term in all', moved: 'Different terms', unique: 'One plan only', some: 'Two of three',
  empty: 'No courses scheduled.', identical: 'The selected plans have the same course schedule.',
  scroll: 'Scroll sideways to see more plans.', guide: 'Courses are aligned by calendar term. Select a count or course for details.',
}

const zh: typeof en = {
  title: '方案对比', back: '返回编辑', edit: '编辑', current: '当前方案',
  choose: '对比方案数量', pair: '两份', trio: '三份', change: '更换第 {n} 列方案',
  switchPlan: '切换查看方案', done: '回到对比', course: '课程详情', notPlanned: '未安排',
  viewTopics: '查看知识点', viewTools: '查看工具', tools: '工具来源', past: '往期与辅助资料',
  noTools: '暂无明确工具记录。', source: '对应课程', only: '本方案独有', shared: '全部共有',
  all: '全部', scope: '仅比较表中所选方案。', noMatch: '没有符合条件的知识点。',
  rules: '先修、共修、互斥与学分', manual: '需本人确认', jump: '定位学期', checksNote: '这些提醒用于核对选课条件。是否符合资格请以校历为准。',
  minimum: '再创建一份方案即可开始对比。',
  overview: '方案概览', scheduled: '已排课程', review: '待核对项',
  credits: '学分', topics: '知识点', coverage: '知识与工具', calendar: '校历提及',
  reported: '课程反馈', noTags: '暂无标签',
  coverageNote: '知识点和工具取自已排课程。工具可能随学期变化，课程关联不代表已掌握。',
  compare: '学期与课程', different: '只看差异', outside: '计划范围外',
  same: '同课同学期', moved: '学期不同', unique: '单一方案独有', some: '仅两份同学期',
  empty: '所选方案暂未排课。', identical: '所选方案的排课安排相同。',
  scroll: '左右滑动查看其他方案。', guide: '按实际学期对齐，点选数量或课号查看详情。',
}

const fr: typeof en = {
  title: 'Comparer les plans', back: 'Retour au plan', edit: 'Modifier', current: 'Plan actuel',
  choose: 'Nombre de plans à comparer', pair: '2 plans', trio: '3 plans', change: 'Changer le plan de la colonne {n}',
  switchPlan: 'Consulter un autre plan', done: 'Retour à la comparaison', course: 'Détails du cours', notPlanned: 'Non prévu',
  viewTopics: 'Voir les thèmes', viewTools: 'Voir les outils', tools: 'Sources des outils', past: 'Sources antérieures et complémentaires',
  noTools: 'Aucun outil précisé.', source: 'Cours associés', only: 'Exclusifs', shared: 'Communs',
  all: 'Tous', scope: 'Comparaison des plans du tableau.', noMatch: 'Aucun thème correspondant.',
  rules: 'Préalables, cours associés, exclusions et crédits', manual: 'À vérifier soi-même', jump: 'Voir le trimestre', checksNote: 'Ces rappels invitent à vérifier votre admissibilité dans l’annuaire.',
  minimum: 'Créez un deuxième plan pour comparer les options.',
  overview: 'Aperçu', scheduled: 'Cours prévus', review: 'Points à vérifier',
  credits: 'crédits', topics: 'Thèmes', coverage: 'Thèmes et outils', calendar: 'Annuaire',
  reported: 'Outils signalés', noTags: 'Aucune étiquette',
  coverageNote: 'Thèmes et outils des cours prévus. Les outils peuvent varier selon le trimestre. Les étiquettes ne certifient aucune compétence.',
  compare: 'Trimestres et cours', different: 'Différences seulement', outside: 'Hors du plan',
  same: 'Même trimestre dans tous', moved: 'Trimestres différents', unique: 'Un seul plan', some: 'Deux plans sur trois',
  empty: 'Aucun cours prévu.', identical: 'Les horaires des cours sont identiques.',
  scroll: 'Faites défiler horizontalement pour voir les autres plans.',
  guide: 'Cours alignés par trimestre réel. Sélectionnez un nombre ou un cours pour en savoir plus.'
}

export default { en, zh, fr }
