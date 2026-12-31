-- Expand the website's planning targets. Published query coverage is versioned separately.
alter table public.learning_paths
  drop constraint learning_paths_target_role_enum,
  add constraint learning_paths_target_role_enum check (target_role_id in (
    'data_analyst', 'business_analyst', 'bi_analyst', 'data_scientist',
    'data_engineer', 'product_analyst', 'operations_analyst', 'financial_risk_analyst',
    'software_developer', 'web_developer', 'actuarial_analyst',
    'statistical_analyst', 'cybersecurity_analyst', 'it_support'
  ));
