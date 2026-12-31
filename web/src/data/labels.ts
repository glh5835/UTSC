/** Localized display names. Canonical values remain the keys used by filters and storage. */

import type { Lang } from '../i18n/lang'
import type { CanonicalRoleId } from '../features/market/criteria'

export interface BilingualLabel {
  en: string
  zh: string
  fr?: string
}

export function labelFor(map: Record<string, BilingualLabel>, value: string, lang: Lang): string {
  const entry = map[value]
  if (!entry) return value
  return entry[lang] ?? entry.en
}

export const ROLE_LABELS: Record<string, Required<BilingualLabel>> = {
  data_analyst: { en: 'Data Analyst', zh: '数据分析师', fr: "Analyste de données" },
  business_analyst: { en: 'Business Analyst', zh: '业务分析师', fr: "Analyste d’affaires" },
  bi_analyst: { en: 'BI / Reporting Analyst', zh: 'BI／报表分析师', fr: "Analyste en intelligence d’affaires" },
  data_scientist: { en: 'Data Scientist', zh: '数据科学家', fr: "Scientifique des données" },
  data_engineer: { en: 'Data Engineer', zh: '数据工程师', fr: "Ingénieur de données" },
  product_analyst: { en: 'Product Analyst', zh: '产品分析师', fr: "Analyste de produits" },
  operations_analyst: { en: 'Operations Analyst', zh: '运营分析师', fr: "Analyste des opérations" },
  financial_risk_analyst: { en: 'Financial / Risk Analyst', zh: '金融／风险分析师', fr: "Analyste des finances et des risques" },
  software_developer: { en: 'Software Developer', zh: '软件开发人员', fr: 'Développeur de logiciels' },
  web_developer: { en: 'Web Developer', zh: '网页开发人员', fr: 'Développeur Web' },
  actuarial_analyst: { en: 'Actuarial Analyst', zh: '精算分析师', fr: 'Analyste en actuariat' },
  statistical_analyst: { en: 'Statistical Analyst', zh: '统计分析师', fr: 'Analyste statistique' },
  cybersecurity_analyst: { en: 'Cybersecurity Analyst', zh: '网络安全分析师', fr: 'Analyste en cybersécurité' },
  it_support: { en: 'IT Support', zh: 'IT 技术支持', fr: 'Soutien informatique' },
} satisfies Record<CanonicalRoleId, Required<BilingualLabel>>

export const ROLE_SUBTYPE_LABELS: Record<string, BilingualLabel> = {
  financial_analysis: { en: 'Financial analysis', zh: '金融分析', fr: "Analyse financière" },
  risk_analysis: { en: 'Risk analysis', zh: '风险分析', fr: "Analyse des risques" },
}

export const ROLE_CLASSIFICATION_STATUS_LABELS: Record<string, BilingualLabel> = {
  classified: { en: 'Classified', zh: '已分类', fr: "Classé" },
  needs_review: { en: 'Needs review', zh: '待复核', fr: "À vérifier" },
  outside_scope: { en: 'Outside scope', zh: '范围外', fr: "Hors périmètre" },
}

export const CAREER_LEVEL_LABELS: Record<string, BilingualLabel> = {
  internship: { en: 'Internship', zh: '实习', fr: "Stage" },
  new_grad: { en: 'New grad', zh: '应届毕业生', fr: "Diplômé récent" },
  entry_level: { en: 'Entry level', zh: '初级入门', fr: "Début de carrière" },
  unknown: { en: 'Unknown', zh: '未知', fr: "Inconnu" },
  potential_senior: { en: 'Potential senior (review)', zh: '可能偏资深（待复核）', fr: "Poste possiblement expérimenté (à vérifier)" },
}

export const MARKET_AREA_LABELS: Record<string, BilingualLabel> = {
  toronto_gta: { en: 'Toronto / GTA', zh: '多伦多／大多伦多地区', fr: "Toronto et sa région" },
  montreal_metro: { en: 'Montreal metro', zh: '蒙特利尔都会区', fr: "Région de Montréal" },
  other_canada: { en: 'Other Canada', zh: '加拿大其他地区', fr: "Ailleurs au Canada" },
  unknown: { en: 'Unknown', zh: '未知', fr: "Inconnu" },
}

export const DATE_PRECISION_LABELS: Record<string, BilingualLabel> = {
  datetime: { en: 'Exact time (UTC)', zh: '精确时间（UTC）', fr: "Heure exacte (UTC)" },
  date: { en: 'Date only', zh: '仅日期', fr: "Date seulement" },
  unknown: { en: 'Unknown date', zh: '日期未知', fr: "Date inconnue" },
}

export const DESCRIPTION_STATUS_LABELS: Record<string, BilingualLabel> = {
  available: { en: 'Description available', zh: '有职位描述', fr: "Description disponible" },
  missing: { en: 'Description missing', zh: '缺少职位描述', fr: "Description manquante" },
  unavailable: { en: 'Description unavailable', zh: '描述不可用', fr: "Description indisponible" },
}

export const OPPORTUNITY_KIND_LABELS: Record<string, BilingualLabel> = {
  event: { en: 'Event', zh: '活动', fr: "Événement" },
  ongoing_opportunity: { en: 'Ongoing opportunity', zh: '持续机会', fr: "Activité continue" },
}

export const ACTIVITY_TYPE_LABELS: Record<string, BilingualLabel> = {
  workshop: { en: 'Workshop', zh: '工作坊', fr: "Atelier" },
  competition: { en: 'Competition', zh: '竞赛', fr: "Concours" },
  talk: { en: 'Talk', zh: '讲座', fr: "Conférence" },
  networking: { en: 'Networking', zh: '社交联谊', fr: "Réseautage" },
  social: { en: 'Social', zh: '社交活动', fr: "Rencontre sociale" },
  recruitment: { en: 'Recruitment', zh: '招募', fr: "Recrutement" },
  volunteering: { en: 'Volunteering', zh: '志愿服务', fr: "Bénévolat" },
  research: { en: 'Research', zh: '研究', fr: "Recherche" },
  other: { en: 'Other', zh: '其他', fr: "Autre" },
}

export const TOPIC_LABELS: Record<string, BilingualLabel> = {
  data_ai: { en: 'Data & AI', zh: '数据与 AI', fr: "Données et IA" },
  software: { en: 'Software', zh: '软件', fr: "Logiciels" },
  finance: { en: 'Finance', zh: '金融', fr: "Finance" },
  business: { en: 'Business', zh: '商业', fr: "Affaires" },
  arts_culture: { en: 'Arts & culture', zh: '艺术与文化', fr: "Arts et culture" },
  community: { en: 'Community', zh: '社区', fr: "Communauté" },
  other: { en: 'Other', zh: '其他', fr: "Autre" },
}

export const BEGINNER_LEVEL_LABELS: Record<string, BilingualLabel> = {
  beginner_friendly: { en: 'Beginner friendly', zh: '适合新手', fr: "Pour débutants" },
  prerequisites_required: { en: 'Prerequisites required', zh: '需要先修条件', fr: "Préalables requis" },
  unknown: { en: 'Unknown', zh: '未知', fr: "Inconnu" },
}

export const FORMAT_LABELS: Record<string, BilingualLabel> = {
  online: { en: 'Online', zh: '线上', fr: "En ligne" },
  in_person: { en: 'In person', zh: '线下', fr: "En personne" },
  hybrid: { en: 'Hybrid', zh: '混合', fr: "Hybride" },
  unknown: { en: 'Unknown', zh: '未知', fr: "Inconnu" },
}

export const REVIEW_STATUS_LABELS: Record<string, BilingualLabel> = {
  draft: { en: 'Draft', zh: '草稿', fr: "Brouillon" },
  needs_review: { en: 'Needs review', zh: '待复核', fr: "À vérifier" },
  approved: { en: 'Approved', zh: '已批准', fr: "Approuvé" },
  rejected: { en: 'Rejected', zh: '已拒绝', fr: "Rejeté" },
  archived: { en: 'Archived', zh: '已归档', fr: "Archivé" },
}

export const RESOURCE_TYPE_LABELS: Record<string, BilingualLabel> = {
  course: { en: 'Course', zh: '课程', fr: "Cours" },
  tutorial: { en: 'Tutorial', zh: '教程', fr: "Tutoriel" },
  project: { en: 'Project', zh: '项目', fr: "Projet" },
  competition: { en: 'Competition', zh: '竞赛', fr: "Concours" },
  club: { en: 'Club', zh: '社团', fr: "Club" },
  event: { en: 'Event', zh: '活动', fr: "Événement" },
  documentation: { en: 'Documentation', zh: '文档', fr: "Documentation" },
  other: { en: 'Other', zh: '其他', fr: "Autre" },
}

export const LEVEL_LABELS: Record<string, BilingualLabel> = {
  beginner: { en: 'Beginner', zh: '入门', fr: "Débutant" },
  intermediate: { en: 'Intermediate', zh: '进阶', fr: "Intermédiaire" },
  advanced: { en: 'Advanced', zh: '高级', fr: "Avancé" },
  unknown: { en: 'Unknown', zh: '未知', fr: "Inconnu" },
}

export const RUN_STATUS_LABELS: Record<string, BilingualLabel> = {
  complete: { en: 'Complete', zh: '完整', fr: "Complet" },
  partial: { en: 'Partial', zh: '部分', fr: "Partiel" },
}

export const SKILL_CATEGORY_LABELS: Record<string, BilingualLabel> = {
  technical: { en: 'Technical', zh: '技术技能', fr: "Technique" },
  soft: { en: 'Soft', zh: '软技能', fr: "Relationnelle" },
}
