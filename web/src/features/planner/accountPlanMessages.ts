const zh = {
  review:'查看账号新版', current:'保留本页草稿', lost:'账号里已找不到这份方案。', export:'导出当前草稿',
  compareHint:'以下列出从本页草稿切换到账号新版的变化。查看不会修改任何课表。可以先导出草稿，刷新账号后再从文件导入为独立方案。',
  primary:'主课表', saved:'已保存到当前账号', replaced:'保存将更新所选课表，可在历史版本中恢复。', confirm:'确认更新这份课表',
  removed:'将移除', back:'返回编辑', reload:'刷新账号方案', undo:'放弃未保存的修改', undoHint:'确定放弃当前尚未保存的修改吗？',
  imported:(n:number) => n ? '已新增 ' + n + ' 份方案，主课表未改动。' : '这些方案已导入，没有新增或覆盖任何课表。',
  hint:'主课表独立保留。新建、复制、改名和删除会同步到账号。排课修改请点击保存。', busy:'正在同步…',
  limit:'账号最多可保存 12 份附加方案。请刷新后重新选择。', duplicate:'名称已使用，请换一个名称。',
  fail:'未能确认同步结果。请检查连接并刷新账号方案。', historyError:'无法读取历史版本，请重试。', restoreError:'未能确认恢复结果，请刷新核对。',
  stale:'其他页面已修改这份课表。请核对后重新加载，当前修改尚未写入。', changed:'请先保存或放弃当前修改，再切换或导入方案。',
  missing:'本机账号课表服务暂时不可用，当前只能临时编辑。', refreshed:'账号方案已更新。', account:'账号',
}
const en: typeof zh = {
  review:'Review account version', current:'Keep draft on page', lost:'This plan is no longer in your account.', export:'Export draft',
  compareHint:'These changes would apply if you reloaded the account version. Reviewing them leaves your draft intact. Export your draft before reloading to import it as a separate plan later.',
  primary:'Main schedule', saved:'Saved to your account', replaced:'This updates only the selected plan. You can restore an earlier version from history.', confirm:'Confirm plan update',
  removed:'Courses to remove', back:'Back to editing', reload:'Refresh account plans', undo:'Discard changes', undoHint:'Discard unsaved changes to this plan?',
  imported:n=>n ? 'New plans added: ' + n + '. The main schedule is unchanged.' : 'Already imported. No plans were added or overwritten.',
  hint:'Your main schedule stays separate. Creating, copying, renaming and deleting syncs immediately. Save course edits explicitly.', busy:'Syncing…',
  limit:'Your account can store 12 additional plans. Refresh and select fewer plans.', duplicate:'That name is taken. Choose another.',
  fail:'Sync could not be confirmed. Check your connection and refresh account plans.', historyError:'Cannot load history. Try again.', restoreError:'Restore unconfirmed. Refresh to verify.',
  stale:'Another page changed this plan. Check before reloading. Your changes have not been saved.', changed:'Save or discard edits before switching or importing plans.',
  missing:'Account plans are unavailable. Changes are temporary.', refreshed:'Account plans refreshed.', account:'Account',
}
const fr: typeof zh = {
  review:'Vérifier la version du compte', current:'Garder le brouillon', lost:'Ce plan n’est plus dans votre compte.', export:'Exporter le brouillon',
  compareHint:'Voici les modifications si vous rechargez la version du compte. Votre brouillon reste intact pendant la consultation. Exportez-le avant de recharger pour pouvoir l’importer séparément ensuite.',
  primary:'Plan principal', saved:'Enregistré dans votre compte', replaced:'Seul le plan choisi sera modifié. Les versions précédentes restent dans l’historique.', confirm:'Confirmer la mise à jour',
  removed:'Cours à retirer', back:'Revenir au plan', reload:'Actualiser les plans', undo:'Annuler les modifications', undoHint:'Abandonner les modifications non enregistrées ?',
  imported:n=>n ? 'Plans ajoutés : ' + n + '. Le plan principal est inchangé.' : 'Plans déjà importés. Aucun ajout ni remplacement.',
  hint:'Le plan principal reste séparé. Création, copie, changement de nom et suppression sont synchronisés immédiatement. Enregistrez les modifications des cours.', busy:'Synchronisation…',
  limit:'Limite de 12 plans supplémentaires. Actualisez puis sélectionnez moins de plans.', duplicate:'Ce nom existe déjà.',
  fail:'Synchronisation non confirmée. Vérifiez la connexion et actualisez les plans.', historyError:'Historique indisponible. Réessayez.', restoreError:'Restauration non confirmée. Actualisez pour vérifier.',
  stale:'Le plan a changé dans un autre onglet. Modifications non enregistrées. Vérifiez avant de recharger.', changed:'Enregistrez ou annulez les modifications avant de changer de plan ou d’importer.',
  missing:'Plans du compte indisponibles. Les modifications sont temporaires.', refreshed:'Plans actualisés.', account:'Compte',
}
export default {zh,en,fr}
