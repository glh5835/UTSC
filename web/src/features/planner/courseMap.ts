import type { Lang } from '../../i18n/lang'
import { mappings } from './courseMapData'

const translations: Record<string, readonly [string, string]> = {
  '回归与统计建模': ['Regression and statistical modelling', 'Régression et modélisation statistique'],
  '微积分': ['Calculus', 'Calcul différentiel et intégral'],
  '机器学习': ['Machine learning', 'Apprentissage automatique'],
  '统计推断': ['Statistical inference', 'Inférence statistique'],
  '优化': ['Optimization', 'Optimisation'],
  '概率论': ['Probability', 'Probabilités'],
  '统计报告与结果沟通': ['Statistical reporting and communication', 'Rapports statistiques et communication'],
  '金融数学与风险建模': ['Financial mathematics and risk modelling', 'Mathématiques financières et modélisation du risque'],
  '线性代数': ['Linear algebra', 'Algèbre linéaire'],
  '几何与拓扑': ['Geometry and topology', 'Géométrie et topologie'],
  '数据库': ['Databases', 'Bases de données'],
  '数据结构与算法': ['Data structures and algorithms', 'Structures de données et algorithmes'],
  '微分方程': ['Differential equations', 'Équations différentielles'],
  '离散数学与图论': ['Discrete mathematics and graph theory', 'Mathématiques discrètes et théorie des graphes'],
  '数学分析': ['Mathematical analysis', 'Analyse mathématique'],
  '编程基础': ['Programming fundamentals', 'Bases de la programmation'],
  '软件设计与工程': ['Software design and engineering', 'Conception et génie logiciel'],
  '数据可视化': ['Data visualization', 'Visualisation de données'],
  '实验设计与数据收集': ['Experimental design and data collection', 'Plans d’expériences et collecte de données'],
  '随机过程': ['Stochastic processes', 'Processus stochastiques'],
  '统计模拟': ['Statistical simulation', 'Simulation statistique'],
  '数值计算': ['Numerical computing', 'Calcul numérique'],
  '抽象代数': ['Abstract algebra', 'Algèbre abstraite'],
  'Web开发': ['Web development', 'Développement web'],
  '操作系统与系统编程': ['Operating systems and systems programming', 'Systèmes d’exploitation et programmation système'],
  '项目管理': ['Project management', 'Gestion de projet'],
  '信息安全': ['Information security', 'Sécurité de l’information'],
  '计算机网络': ['Computer networks', 'Réseaux informatiques'],
  '人工智能': ['Artificial intelligence', 'Intelligence artificielle'],
  '数据科学流程': ['Data science workflow', 'Démarche en science des données'],
  '大数据与分析': ['Big data analytics', 'Analyse des mégadonnées'],
  '因果推断': ['Causal inference', 'Inférence causale'],
  '多元统计分析': ['Multivariate analysis', 'Analyse multivariée'],
  '密码学': ['Cryptography', 'Cryptographie'],
  '博弈论': ['Game theory', 'Théorie des jeux'],
  '数学建模': ['Mathematical modelling', 'Modélisation mathématique'],
  '理论计算机科学': ['Theoretical computer science', 'Informatique théorique'],
  '创业与产品开发': ['Entrepreneurship and product development', 'Entrepreneuriat et développement de produits'],
  '数理逻辑与集合论': ['Logic and set theory', 'Logique et théorie des ensembles'],
  '计算机组成': ['Computer organization', 'Architecture des ordinateurs'],
  '人机交互与UI/UX设计': ['Human-computer interaction and UI/UX', 'Interaction humain-machine et UI/UX'],
  '时间序列分析': ['Time series analysis', 'Analyse des séries chronologiques'],
  '网络分析': ['Network analysis', 'Analyse des réseaux'],
  '编程语言原理': ['Programming language principles', 'Principes des langages de programmation'],
  '编译器设计与优化': ['Compiler design and optimization', 'Conception et optimisation de compilateurs'],
  '高性能计算': ['High-performance computing', 'Calcul de haute performance'],
  '计算机图形学': ['Computer graphics', 'Infographie'],
  '机器人与自动化': ['Robotics and automation', 'Robotique et automatisation'],
  '区块链': ['Blockchain', 'Chaîne de blocs'],
  '技术伦理与隐私': ['Technology ethics and privacy', 'Éthique et vie privée'],
  '机器学习理论': ['Machine learning theory', 'Théorie de l’apprentissage automatique'],
  '数论': ['Number theory', 'Théorie des nombres'],
  '数学教育': ['Mathematics education', 'Didactique des mathématiques'],
  '数学史': ['History of mathematics', 'Histoire des mathématiques'],
  '通识数学': ['General mathematics', 'Mathématiques générales'],
  '沟通与展示': ['Communication and presentation', 'Communication et présentation'],
  'Unix 类环境': ['Unix-like systems', 'Environnements de type Unix'],
  '汇编语言': ['Assembly language', 'Langage assembleur'],
  'ARMv7-A 汇编': ['ARMv7-A assembly', 'Assembleur ARMv7-A'],
  '开源 DBMS（未指名）': ['Open-source DBMS (unspecified)', 'SGBD libre non précisé'],
  'x86 模拟器': ['x86 emulator', 'Émulateur x86'],
  'SQL 数据库': ['SQL databases', 'Bases de données SQL'],
  'SAS 或 R': ['SAS or R', 'SAS ou R'],
  '（示例）': [' (example)', ' (exemple)'],
  '（举例）': [' (examples)', ' (exemples)'],
  '（基础）': [' (basics)', ' (bases)'],
  '（通常）': [' (typical)', ' (habituel)'],
  '（鼓励使用）': [' (encouraged)', ' (conseillé)'],
  '（可选）': [' (optional)', ' (facultatif)'],
  '（往期）': [' (past)', ' (passé)'],
  '（教程）': [' (tutorial)', ' (tutoriel)'],
  '（项目示例）': [' (project example)', ' (exemple de projet)'],
  '（学习资源）': [' (resource)', ' (ressource)'],
  '校历举例': ['Calendar example', 'Exemple de l’annuaire'],
  '学期差异': ['Term variation', 'Selon le trimestre'],
  '审核补充': ['Reported tools', 'Outils signalés'],
  '校历说明': ['Calendar', 'Annuaire'],
  '历史资料': ['Past offerings', 'Cours antérieurs'],
  '辅助资料': ['Supplementary', 'Complément'],
  '学期反馈': ['Term report', 'Trimestre indiqué'],
  '重复待核': ['Source unverified', 'Source à vérifier'],
  '课号待核': ['Course code to verify', 'Code à vérifier'],
  '待确认': ['Tools unconfirmed', 'Outils à confirmer'],
  '暂不标注': ['Topics vary', 'Thèmes variables'],
  '秋': ['Fall', 'Automne'],
  '冬': ['Winter', 'Hiver'],
  '夏': ['Summer', 'Été'],
}

export function skillLabel(value: string, lang: Lang): string {
  if (lang === 'zh') return value
  const col = lang === 'fr' ? 1 : 0
  return translations[value]?.[col] ?? value.replace(/（[^）]+）/g, part => translations[part]?.[col] ?? part)
}

export interface CourseMapping {
  id: string
  title: string
  topics: readonly string[]
  calendar: readonly string[]
  review: readonly string[]
  scope: string
  term: string
  skillId: string
}

const split = (v: string) => v ? v.split('、') : []
export const COURSE_MAP: readonly CourseMapping[] = mappings.map(
  ([id, title, topics, calendar, review, scope, term, skillId]) => ({
    id, title, topics: split(topics), calendar: split(calendar), review: split(review), scope, term, skillId,
  }),
)
export const COURSE_BY_ID: ReadonlyMap<string, CourseMapping> = new Map(COURSE_MAP.map(c => [c.id, c]))

function normalize(value: string) {
  return value.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
}

// Look up short language names as whole tools. SQL should not match PostgreSQL.
const toolsOf = (course: CourseMapping) => [...course.calendar, ...course.review]
const toolKey = (tool: string) => normalize(tool.split('（')[0])
const index = new Map(COURSE_MAP.map(course => {
  const tools = toolsOf(course)
  const terms = [...course.topics, ...tools].flatMap(t => [t, skillLabel(t, 'en'), skillLabel(t, 'fr')])
  return [course.id, {
    terms: [course.title, ...terms].map(normalize),
    tools: tools.flatMap(t => t.split(' 或 ')).map(toolKey),
  }]
}))
const exact = new Set([...index.values()].flatMap(v => v.tools))
export function matchesCourse(course: CourseMapping, query: string): boolean {
  const q = normalize(query)
  if (!q) return true
  const entry = index.get(course.id)
  if (!entry) return false
  if (exact.has(q)) return entry.tools.includes(q) || (q === 'sql' && entry.tools.includes('sql 数据库'))
  return course.id.toLowerCase().includes(q.replace(/\s/g, '')) || entry.terms.some(t => t.includes(q))
}
