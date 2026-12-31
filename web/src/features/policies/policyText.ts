import type { Lang } from '../../i18n/lang'

export const CONTACT_EMAIL = 'hello@careerprereq.com'
export const POLICIES_UPDATED = '2026-12-30'
export type PolicyId = 'privacy' | 'terms' | 'contact'
export const POLICY_IDS: readonly PolicyId[] = ['privacy', 'terms', 'contact']

/** Plain strings are paragraphs; arrays are bullet lists. {email} becomes a link. */
export interface PolicySection { heading: string; body: (string | string[])[] }
export interface Policy { link: string; title: string; intro: string; sections: PolicySection[] }

export const POLICY_UI: Record<Lang, { updated: string; nav: string; consentBefore: string; consentAnd: string; consentAfter: string }> = {
  zh: { updated: '更新日期', nav: '网站说明', consentBefore: '创建账号即表示你同意', consentAnd: '，并已阅读', consentAfter: '。' },
  en: { updated: 'Last updated', nav: 'Site policies', consentBefore: 'By creating an account, you agree to the', consentAnd: ' and confirm that you have read the', consentAfter: '.' },
  fr: { updated: 'Dernière mise à jour', nav: 'Politiques du site', consentBefore: 'En créant un compte, vous acceptez les', consentAnd: ' et confirmez avoir lu la', consentAfter: '.' },
}

export const POLICIES: Record<Lang, Record<PolicyId, Policy>> = {
  zh: {
    privacy: {
      link: '隐私政策', title: '隐私政策',
      intro: 'Career Prereq 由 Career Prereq 学生团队运营，是面向 UTSC 学生的独立项目，不隶属于多伦多大学或 UTSC，也未获其认可。本页说明我们保存哪些信息、用来做什么，以及你怎样删除。',
      sections: [
        { heading: '不登录也能用', body: ['浏览市场数据、课程、学习资源和活动都不需要账号。我们不投放广告，不使用广告或统计跟踪工具，也不出售个人信息。'] },
        { heading: '创建账号后保存的信息', body: [
          '只保存你注册时填写的，以及你自己选择保存的内容：',
          ['邮箱和加密处理后的密码', '显示名称（可不填）', '已完成的课程、确认过的技能，以及你写下的经历', '收藏、学习路径、课程计划及其历史版本', '活动标签、提醒设置，以及已经提醒过的活动'],
          '这些信息只用来提供对应的功能。其他用户看不到。负责维护网站的少数团队成员有数据库权限，只在排查问题或处理你的请求时使用。请不要在经历里填写学号、健康情况等敏感信息。',
        ] },
        { heading: '保存在你浏览器里的信息', body: ['语言、外观、登录状态、访客课程计划、未保存的草稿和活动设置会存在你的浏览器里。清除网站数据就会删除。使用公共电脑时，请退出登录并关闭自动保存。'] },
        { heading: '帮助我们运行网站的服务', body: [
          ['Cloudflare：提供网站访问和安全防护，会处理 IP 地址等访问记录', 'Supabase：保存账号和你存下的内容', 'Resend：发送验证邮箱和重设密码的邮件', 'Zoho：保存你写给我们的邮件'],
          '这些服务可能在加拿大以外的地方处理信息，包括美国，并受当地法律约束。',
        ] },
        { heading: '保存多久、怎样删除', body: [
          '账号信息会保存到你删除账号为止。登录后，可以在“我的”里的账号设置中自行删除账号，账号和上面列出的内容会一起删除。服务商的备份可能会再保留一段时间，之后自动清除。',
          '想查看、更正或删除自己的信息，也可以写信到 {email}。为了保护你的账号，我们可能会请你用注册邮箱联系。',
          '你写给我们的邮件，只用来处理你的问题和留存处理记录。',
        ] },
        { heading: '安全和投诉', body: ['网站用加密连接传输数据，数据库限制每个账号只能读取自己的内容。没有任何系统能保证绝对安全。如果发生可能对你造成严重影响的泄露，我们会用注册邮箱通知你。', '对我们的处理不满意，可以先写信给我们，也可以向加拿大隐私专员办公室（Office of the Privacy Commissioner of Canada）投诉。'] },
        { heading: '公开活动和招聘信息', body: [
          '活动信息来自 UTSC 社团和部门的公开 Instagram 帖子。我们会私下保存帖子的文字和图片用于核对，活动结束后按期清理，只留下帖子编号、链接和审核结果。网站展示活动事实，并附上原帖链接。',
          '职位样本来自公开招聘信息。网页只显示统计结果；网站的公开数据文件列出职位标题、公司、原链接、日期、所在地区和识别出的技能，不包含职位描述。描述原文只在私下保存，用于统计和更正。',
        ] },
        { heading: '政策变动', body: ['有重要变动时，我们会更新本页日期，并在网站上提示。'] },
      ],
    },
    terms: {
      link: '使用条款', title: '使用条款',
      intro: '使用 Career Prereq 就表示你同意下面的内容。网站面向大学生，不面向 13 岁以下的儿童。',
      sections: [
        { heading: '独立项目', body: ['Career Prereq 是学生独立项目，不是多伦多大学或 UTSC 的官方网站，也不代表学校、社团或雇主。文中出现的学校、课程、社团和公司名称只用于说明信息来源。'] },
        { heading: '信息仅供参考', body: [
          ['市场数据来自职位样本，不代表整个就业市场。样本较少时，比例可能变化很大。', '技能由程序从职位描述中识别，可能遗漏或出错。', '活动时间、地点和参加资格可能改变，请以主办方原帖为准。', '排课提示、先修课和毕业要求检查不能代替校历、Degree Explorer 或学业顾问。', '使用本网站不保证能选上课、毕业、获得面试或找到工作。'],
        ] },
        { heading: '你的账号', body: ['请使用自己的邮箱，保管好密码，不要登录别人的账号。你写下的内容归你所有；我们只在提供功能所需的范围内保存和处理。'] },
        { heading: '请不要', body: [
          ['攻击网站、绕过访问限制，或干扰他人使用', '用程序大量抓取页面，或把网站数据重新打包出售', '上传他人的个人信息、违法或侵权内容', '让别人误以为你代表 Career Prereq 或多伦多大学'],
        ] },
        { heading: '他人的内容', body: ['帖子、课程说明、教程和招聘信息归原作者或机构所有。网站上的外部链接由对方负责。'] },
        { heading: '服务变动', body: ['网站免费提供，可能出错、中断或改版，也可能停止运营。重要的课程计划请自行留一份备份。严重违反这些条款的账号可能会被停用。在法律允许的范围内，我们不对依赖网站信息造成的损失负责。'] },
        { heading: '联系我们', body: ['对条款有疑问，请写信到 {email}。'] },
      ],
    },
    contact: {
      link: '更正与下架', title: '更正、下架与联系',
      intro: '发现信息有误，或希望我们不再收录你的内容，请写信到 {email}。我们一般会在 5 个工作日内回复。',
      sections: [
        { heading: '信息有误', body: ['邮件标题请写 Correction，并附上：', ['网站页面或原帖的链接', '哪里不对，正确的内容是什么', '可以核对的来源，例如官方页面或更新后的帖子']] },
        { heading: '社团和部门：要求下架', body: [
          '邮件标题请写 Removal，附上帖子链接，或说明希望整个账号不再被收录。为确认是主办方本人提出，我们可能会请你用社团的官方邮箱或 Instagram 账号确认。',
          '确认后，我们会删除保存的帖子内容，以后不再采集该帖子，并在下一次更新时把它从网站上移除。我们会留下帖子编号，避免再次收录。已经公开过的旧版数据文件，可能仍在代码仓库的历史记录里；如果需要一并处理，请在信里说明。',
          '如果帖子里有你的照片、姓名或联系方式，你本人也可以要求移除。',
        ] },
        { heading: '雇主和内容作者', body: ['如果职位条目、教程链接或其他内容需要更正或移除，请附上链接，并说明你与该内容的关系。'] },
        { heading: '隐私请求', body: ['邮件标题请写 Privacy。想删除账号，登录后可以在账号设置里直接操作，不用写信。'] },
        { heading: '合作和其他问题', body: ['社团合作、课堂分享、使用问题和建议，也欢迎写信到 {email}。'] },
      ],
    },
  },
  en: {
    privacy: {
      link: 'Privacy', title: 'Privacy policy',
      intro: 'Career Prereq is run by the Career Prereq student team. It is an independent project for UTSC students. It is not affiliated with or endorsed by the University of Toronto or UTSC. This page explains what we keep, why, and how you can delete it.',
      sections: [
        { heading: 'You can use the site without an account', body: ['Market data, courses, learning resources and activities are open to everyone. We show no ads, use no advertising or analytics trackers, and do not sell personal information.'] },
        { heading: 'What we keep when you create an account', body: [
          'We keep only what you enter at sign-up and what you choose to save:',
          ['your email address and a hashed password', 'a display name, if you add one', 'courses you completed, skills you confirmed and experiences you wrote', 'favourites, learning paths, course plans and their earlier versions', 'activity tags, reminder settings and the activities you were already told about'],
          'We use this information only to provide those features. Other users cannot see it. A few team members who maintain the site have database access, and use it only to fix problems or handle your requests. Please leave out sensitive details, such as your student number or health information.',
        ] },
        { heading: 'What stays in your browser', body: ['Your language, appearance, sign-in session, guest course plan, unsaved drafts and activity settings are stored in your browser. Clearing the site’s data removes them. On a shared computer, sign out and turn off autosave.'] },
        { heading: 'Services that help us run the site', body: [
          ['Cloudflare delivers and protects the site, and processes access records such as IP addresses.', 'Supabase stores accounts and what you save.', 'Resend sends the emails that confirm your address or reset your password.', 'Zoho stores the emails you send us.'],
          'These services may process information outside Canada, including in the United States, where local laws apply.',
        ] },
        { heading: 'How long we keep it and how to delete it', body: [
          'We keep account information until you delete your account. After signing in, you can delete it yourself in the account settings under “My”. This removes the account and everything listed above. Our providers’ backups may keep a copy for a limited time before it is cleared.',
          'You can also write to {email} to see, correct or delete your information. To protect your account, we may ask you to write from the address you registered.',
          'We use the emails you send us only to handle your request and keep a record of it.',
        ] },
        { heading: 'Security and complaints', body: ['Data travels over encrypted connections, and the database lets each account read only its own content. No system is completely secure. If a breach could seriously affect you, we will tell you at the address you registered.', 'If you are unhappy with how we handle your information, you can write to us first. You can also complain to the Office of the Privacy Commissioner of Canada.'] },
        { heading: 'Public activities and job postings', body: [
          'Activity details come from public Instagram posts by UTSC clubs and departments. We privately keep the text and images of those posts to check the facts, and clear them on a schedule after the activity ends. We keep only the post’s ID, link and review result. The site shows the facts and links to the original post.',
          'The job sample comes from public postings. Pages show only combined statistics. The site’s public data file lists each posting’s title, employer, original link, dates, region and detected skills. It does not include job descriptions. We keep the original descriptions privately for analysis and corrections.',
        ] },
        { heading: 'Changes', body: ['When something important changes, we will update the date on this page and post a notice on the site.'] },
      ],
    },
    terms: {
      link: 'Terms', title: 'Terms of use',
      intro: 'By using Career Prereq, you agree to the following. The site is for university students, not for children under 13.',
      sections: [
        { heading: 'An independent project', body: ['Career Prereq is an independent student project. It is not an official website of the University of Toronto or UTSC, and it does not represent the university, any club or any employer. Names of schools, courses, clubs and companies only identify where information comes from.'] },
        { heading: 'Information is for reference', body: [
          ['Market data comes from a sample of job postings, not the whole job market. Percentages can shift a lot when a sample is small.', 'Skills are detected by software in job descriptions. Some may be missed or wrong.', 'Activity times, places and eligibility can change. The organizer’s original post is the authority.', 'Course planning hints, prerequisite checks and degree requirement checks do not replace the Calendar, Degree Explorer or an academic advisor.', 'Using this site does not guarantee a course spot, graduation, an interview or a job.'],
        ] },
        { heading: 'Your account', body: ['Use your own email address, keep your password safe, and do not sign in to anyone else’s account. What you write belongs to you. We store and process it only as needed to provide the features.'] },
        { heading: 'Please do not', body: [
          ['attack the site, bypass access limits or disrupt other people’s use', 'scrape pages in bulk, or repackage and sell the site’s data', 'upload other people’s personal information, or unlawful or infringing content', 'suggest that you represent Career Prereq or the University of Toronto'],
        ] },
        { heading: 'Other people’s content', body: ['Posts, course descriptions, tutorials and job postings belong to their authors or organizations. External sites are responsible for their own content.'] },
        { heading: 'Changes to the service', body: ['The site is free. It may contain errors, go offline, change or close. Keep your own copy of any course plan that matters to you. We may suspend accounts that seriously break these terms. To the extent the law allows, we are not responsible for losses caused by relying on information on the site.'] },
        { heading: 'Contact', body: ['If you have a question about these terms, write to {email}.'] },
      ],
    },
    contact: {
      link: 'Corrections and removal', title: 'Corrections, removal and contact',
      intro: 'If something is wrong, or you would like us to stop listing your content, write to {email}. We usually reply within 5 business days.',
      sections: [
        { heading: 'Something is wrong', body: ['Use the subject “Correction” and include:', ['a link to our page or the original post', 'what is wrong and what it should say', 'a source we can check, such as an official page or an updated post']] },
        { heading: 'Clubs and departments: removal', body: [
          'Use the subject “Removal”. Include the link to the post, or tell us that you want your whole account left out. To confirm that the request comes from the organizer, we may ask you to verify it from the club’s official email or Instagram account.',
          'Once confirmed, we delete our saved copy of the post, stop collecting it, and take it off the site in the next update. We keep the post’s ID so that it is not listed again. Older data files that were already public may remain in our code repository’s history. Tell us if you need those handled too.',
          'If a post shows your photo, name or contact details, you can ask us to remove it yourself.',
        ] },
        { heading: 'Employers and authors', body: ['If a job entry, tutorial link or other content should be corrected or removed, send us the link and tell us how you are connected to it.'] },
        { heading: 'Privacy requests', body: ['Use the subject “Privacy”. To delete your account, you do not need to write to us: sign in and use the account settings.'] },
        { heading: 'Partnerships and everything else', body: ['For club partnerships, class visits, questions or suggestions, you are welcome to write to {email}.'] },
      ],
    },
  },
  fr: {
    privacy: {
      link: 'Confidentialité', title: 'Politique de confidentialité',
      intro: 'Career Prereq est géré par l’équipe étudiante Career Prereq. C’est un projet indépendant destiné aux étudiants de l’UTSC. Il n’est ni affilié à l’Université de Toronto ou à l’UTSC, ni approuvé par elles. Cette page explique ce que nous conservons, pourquoi, et comment le supprimer.',
      sections: [
        { heading: 'Le site s’utilise sans compte', body: ['Les données du marché, les cours, les ressources et les activités sont ouverts à tous. Nous n’affichons aucune publicité, n’utilisons aucun outil de suivi publicitaire ou statistique et ne vendons pas de renseignements personnels.'] },
        { heading: 'Ce que nous conservons si vous créez un compte', body: [
          'Nous conservons seulement ce que vous saisissez à l’inscription et ce que vous choisissez d’enregistrer :',
          ['votre adresse courriel et un mot de passe haché', 'un nom d’affichage, si vous en ajoutez un', 'vos cours réussis, vos compétences confirmées et les expériences que vous décrivez', 'vos favoris, parcours d’apprentissage, plans de cours et leurs versions antérieures', 'vos thèmes d’activités, vos réglages de rappel et les activités déjà signalées'],
          'Ces renseignements servent uniquement à fournir ces fonctions. Les autres utilisateurs ne les voient pas. Quelques membres de l’équipe qui entretiennent le site ont accès à la base de données et l’utilisent seulement pour régler un problème ou traiter vos demandes. N’y inscrivez pas de renseignements sensibles, comme votre numéro étudiant ou votre état de santé.',
        ] },
        { heading: 'Ce qui reste dans votre navigateur', body: ['La langue, l’apparence, la session, le plan de cours d’invité, les brouillons et les réglages d’activités sont enregistrés dans votre navigateur. Effacer les données du site les supprime. Sur un ordinateur partagé, déconnectez-vous et désactivez la sauvegarde automatique.'] },
        { heading: 'Les services qui font fonctionner le site', body: [
          ['Cloudflare diffuse et protège le site, et traite des données d’accès comme les adresses IP.', 'Supabase conserve les comptes et ce que vous enregistrez.', 'Resend envoie les courriels de confirmation et de réinitialisation du mot de passe.', 'Zoho conserve les courriels que vous nous envoyez.'],
          'Ces services peuvent traiter des renseignements hors du Canada, notamment aux États-Unis, où les lois locales s’appliquent.',
        ] },
        { heading: 'Durée de conservation et suppression', body: [
          'Nous conservons les renseignements du compte jusqu’à sa suppression. Une fois connecté, vous pouvez supprimer votre compte dans les paramètres du compte. Le compte et tout ce qui figure ci-dessus sont alors supprimés. Les sauvegardes de nos fournisseurs peuvent en garder une copie pendant une durée limitée.',
          'Vous pouvez aussi écrire à {email} pour consulter, corriger ou supprimer vos renseignements. Pour protéger votre compte, nous pourrions vous demander d’écrire depuis l’adresse inscrite.',
          'Les courriels que vous nous envoyez servent uniquement à traiter votre demande et à en garder une trace.',
        ] },
        { heading: 'Sécurité et plaintes', body: ['Les données circulent par des connexions chiffrées, et la base de données limite chaque compte à son propre contenu. Aucun système n’est totalement sûr. Si une fuite risque de vous toucher gravement, nous vous préviendrons à l’adresse inscrite.', 'Si le traitement de vos renseignements ne vous convient pas, écrivez-nous d’abord. Vous pouvez aussi porter plainte au Commissariat à la protection de la vie privée du Canada.'] },
        { heading: 'Activités et offres d’emploi publiques', body: [
          'Les activités proviennent de publications Instagram publiques de clubs et de services de l’UTSC. Nous conservons en privé le texte et les images pour vérifier les faits, puis nous les effaçons selon un calendrier après l’activité. Nous gardons seulement le numéro de la publication, son lien et le résultat de la vérification. Le site présente les faits et renvoie à la publication d’origine.',
          'L’échantillon d’emplois provient d’offres publiques. Les pages n’affichent que des statistiques globales. Le fichier de données public indique le titre, l’employeur, le lien d’origine, les dates, la région et les compétences repérées. Il ne contient pas les descriptions de poste. Nous conservons les descriptions d’origine en privé, pour l’analyse et les corrections.',
        ] },
        { heading: 'Modifications', body: ['En cas de changement important, nous mettrons à jour la date de cette page et publierons un avis sur le site.'] },
      ],
    },
    terms: {
      link: 'Conditions', title: 'Conditions d’utilisation',
      intro: 'En utilisant Career Prereq, vous acceptez ce qui suit. Le site s’adresse aux étudiants universitaires, et non aux enfants de moins de 13 ans.',
      sections: [
        { heading: 'Un projet indépendant', body: ['Career Prereq est un projet étudiant indépendant. Ce n’est pas un site officiel de l’Université de Toronto ou de l’UTSC, et il ne représente ni l’université, ni un club, ni un employeur. Les noms d’établissements, de cours, de clubs et d’entreprises servent seulement à indiquer la source.'] },
        { heading: 'Des renseignements à titre indicatif', body: [
          ['Les données du marché proviennent d’un échantillon d’offres, et non de tout le marché. Les pourcentages varient beaucoup lorsque l’échantillon est petit.', 'Un logiciel repère les compétences dans les descriptions de poste. Il peut en oublier ou se tromper.', 'L’heure, le lieu et les conditions d’une activité peuvent changer. La publication de l’organisateur fait foi.', 'Les conseils de planification et les vérifications de préalables ou d’exigences ne remplacent ni l’annuaire, ni Degree Explorer, ni un conseiller pédagogique.', 'L’utilisation du site ne garantit ni place dans un cours, ni diplôme, ni entrevue, ni emploi.'],
        ] },
        { heading: 'Votre compte', body: ['Utilisez votre propre adresse courriel, protégez votre mot de passe et n’accédez pas au compte d’autrui. Ce que vous écrivez vous appartient. Nous le conservons et le traitons seulement pour fournir les fonctions.'] },
        { heading: 'À ne pas faire', body: [
          ['attaquer le site, contourner les limites d’accès ou nuire aux autres utilisateurs', 'extraire des pages en masse, ou reconditionner et vendre les données du site', 'téléverser les renseignements personnels d’autrui ou du contenu illégal ou contrefait', 'laisser croire que vous représentez Career Prereq ou l’Université de Toronto'],
        ] },
        { heading: 'Le contenu d’autrui', body: ['Les publications, descriptions de cours, tutoriels et offres d’emploi appartiennent à leurs auteurs ou organismes. Les sites externes sont responsables de leur contenu.'] },
        { heading: 'Évolution du service', body: ['Le site est gratuit. Il peut contenir des erreurs, être interrompu, changer ou fermer. Gardez votre propre copie des plans de cours importants. Nous pouvons suspendre un compte qui enfreint gravement ces conditions. Dans la mesure permise par la loi, nous ne sommes pas responsables des pertes causées par l’utilisation des renseignements du site.'] },
        { heading: 'Nous joindre', body: ['Pour toute question sur ces conditions, écrivez à {email}.'] },
      ],
    },
    contact: {
      link: 'Corrections et retrait', title: 'Corrections, retrait et contact',
      intro: 'Si un renseignement est erroné, ou si vous souhaitez que nous cessions de publier votre contenu, écrivez à {email}. Nous répondons habituellement dans un délai de 5 jours ouvrables.',
      sections: [
        { heading: 'Un renseignement est erroné', body: ['Inscrivez « Correction » dans l’objet et ajoutez :', ['le lien vers notre page ou la publication d’origine', 'l’erreur et le bon renseignement', 'une source vérifiable, comme une page officielle ou une publication mise à jour']] },
        { heading: 'Clubs et services : retrait', body: [
          'Inscrivez « Removal » dans l’objet. Ajoutez le lien de la publication, ou indiquez que vous voulez exclure tout votre compte. Pour confirmer que la demande vient de l’organisateur, nous pourrions vous demander de la valider depuis le courriel ou le compte Instagram officiel du club.',
          'Après confirmation, nous supprimons notre copie de la publication, cessons de la recueillir et la retirons du site à la prochaine mise à jour. Nous gardons son numéro pour éviter de la publier de nouveau. D’anciens fichiers de données déjà publics peuvent rester dans l’historique de notre dépôt de code. Dites-nous si vous voulez que nous nous en occupions aussi.',
          'Si une publication montre votre photo, votre nom ou vos coordonnées, vous pouvez vous-même en demander le retrait.',
        ] },
        { heading: 'Employeurs et auteurs', body: ['Si une offre, un lien vers un tutoriel ou un autre contenu doit être corrigé ou retiré, envoyez-nous le lien et précisez votre rapport avec ce contenu.'] },
        { heading: 'Demandes relatives à la vie privée', body: ['Inscrivez « Privacy » dans l’objet. Pour supprimer votre compte, inutile d’écrire : connectez-vous et utilisez les paramètres du compte.'] },
        { heading: 'Partenariats et autres questions', body: ['Pour un partenariat avec un club, une présentation en classe, une question ou une suggestion, écrivez à {email}.'] },
      ],
    },
  },
}
