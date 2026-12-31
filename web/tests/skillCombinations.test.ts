import { describe, expect, it } from 'vitest'

import type {
  MarketJob,
  Skill,
  UtscBundle,
} from '../src/data/types'

import {
  EMPTY_FILTER,
  CANONICAL_ROLE_IDS,
  RETIRED_ROLE_IDS,
} from '../src/features/market/criteria'

import {
  MIN_ROLE_SAMPLE,
  MIN_COMBINATION_COUNT,
  getSkillSample,
  getSkillCombinations,
  getNextSkills,
  getOverlapDistribution,
  discoverCareers,
} from '../src/features/pathways/skillCombinations'

// Test fixtures

let seq = 0

function job(
  tech: string[] = [],
  overrides: Partial<MarketJob> = {},
): MarketJob {
  seq++

  return {
    job_key: `job-${seq}`,
    source: 'test',
    source_job_id: `id-${seq}`,
    job_title: 'Test job',
    employer_name: null,
    source_url: null,
    role_id: 'data_analyst',
    role_subtype: null,
    role_classification_status: 'classified',
    role_classification_label: null,
    classification_reasons: [],
    career_level: 'new_grad',
    career_level_status: 'classified',
    market_area: 'toronto_gta',
    posted_at: '2026-10-01T12:00:00Z',
    posted_date: '2026-10-01',
    posted_precision: 'datetime',
    source_timezone: null,
    first_seen_at: '2026-10-01T00:00:00Z',
    last_seen_at: '2026-10-02T00:00:00Z',
    technical_skill_ids: tech,
    soft_skill_ids: [],
    description_status: 'available',
    description_analyzable: true,
    ...overrides,
  }
}

function jobs(
  count: number,
  tech: string[] = [],
  overrides: Partial<MarketJob> = {},
): MarketJob[] {
  return Array.from(
    { length: count },
    () => job(tech, overrides),
  )
}

const skills: Skill[] = [
  ...['python', 'sql', 'git', 'excel', 'r'].map(
    (id): Skill => ({
      skill_id: id,
      label: id,
      category: 'technical',
      aliases: [],
    }),
  ),
  ...['teamwork', 'communication'].map(
    (id): Skill => ({
      skill_id: id,
      label: id,
      category: 'soft',
      aliases: [],
    }),
  ),
]

function bundleOf(records: MarketJob[]): UtscBundle {
  return {
    manifest: {
      schema_version: '1.0.0',
      dataset_version: '0.0.1',
      generated_at: '2026-10-27T00:00:00Z',
      collected_from: null,
      collected_to: null,
      posting_from: null,
      posting_to: null,
      query_config_version: 'test',
      run_status: 'complete',
      sample_count: records.length,
    },
    market_jobs: records,
    skills,
    courses: [],
    resources: [],
    opportunities: [],
  }
}

/*
 * Hand-computed sample:
 *
 * Python + SQL + Git    15
 * Python + SQL          10
 * Python + Excel        10
 * SQL + Excel            5
 * No selected skills    10
 *
 * D = 50
 * Python = 35
 * SQL = 30
 * Git = 15
 * Excel = 15
 * Python + SQL = 25
 */

function mainBundle(): UtscBundle {
  return bundleOf([
    ...jobs(15, ['python', 'sql', 'git']),
    ...jobs(10, ['python', 'sql']),
    ...jobs(10, ['python', 'excel']),
    ...jobs(5, ['sql', 'excel']),
    ...jobs(10),
  ])
}

// Shared sample and filtering

describe('B shared sample rules', () => {
  it('pins the B-specific thresholds', () => {
    expect(MIN_ROLE_SAMPLE).toBe(20)
    expect(MIN_COMBINATION_COUNT).toBe(5)
  })

  it('counts formal and analyzable jobs separately', () => {
    const bundle = bundleOf([
      ...jobs(30, ['python']),
      job(['sql'], {
        description_analyzable: false,
        description_status: 'missing',
      }),
      job(['sql'], {
        career_level: 'potential_senior',
      }),
      job(['sql'], {
        role_classification_status: 'needs_review',
      }),
      job(['sql'], {
        role_id: 'business_analyst',
      }),
    ])

    const sample = getSkillSample(
      bundle,
      'data_analyst',
    )

    expect(sample.f).toBe(31)
    expect(sample.d).toBe(30)
    expect(sample.jobs).toHaveLength(30)
  })

  it('preserves non-role filters', () => {
    const bundle = bundleOf([
      ...jobs(30, ['python']),
      ...jobs(10, ['sql'], {
        market_area: 'montreal_metro',
      }),
    ])

    const sample = getSkillSample(
      bundle,
      'data_analyst',
      {
        ...EMPTY_FILTER,
        areas: ['toronto_gta'],
      },
    )

    expect(sample.d).toBe(30)
  })

  it('excludes unknown dates under active date bounds', () => {
    const bundle = bundleOf([
      ...jobs(30, ['python']),
      job(['sql'], {
        posted_at: null,
        posted_date: null,
        posted_precision: 'unknown',
      }),
    ])

    const sample = getSkillSample(
      bundle,
      'data_analyst',
      {
        ...EMPTY_FILTER,
        postedFrom: '2026-10-01',
      },
    )

    expect(sample.d).toBe(30)
  })
})

// B1 — Skill Combinations

describe('B1 skill combinations', () => {
  it('calculates joint frequency and pair lift', () => {
    const rows = getSkillCombinations(
      mainBundle(),
      'data_analyst',
      'technical',
      2,
    )

    expect(rows[0]).toMatchObject({
      ids: ['python', 'sql'],
      n: 25,
      d: 50,
      rate: 0.5,
    })

    expect(rows[0]!.individualRates).toEqual([
      0.7,
      0.6,
    ])

    expect(rows[0]!.lift).toBeCloseTo(
      0.5 / (0.7 * 0.6),
      10,
    )
  })

  it('calculates three-skill combinations', () => {
    const rows = getSkillCombinations(
      mainBundle(),
      'data_analyst',
      'technical',
      3,
    )

    expect(rows).toHaveLength(1)

    expect(rows[0]).toMatchObject({
      ids: ['git', 'python', 'sql'],
      n: 15,
      d: 50,
      rate: 0.3,
    })

    expect(rows[0]!.lift).toBeCloseTo(
      0.3 / (0.3 * 0.7 * 0.6),
      10,
    )
  })

  it('filters combinations by selected skills', () => {
    const rows = getSkillCombinations(
      mainBundle(),
      'data_analyst',
      'technical',
      2,
      ['python'],
    )

    expect(rows).toHaveLength(3)

    expect(
      rows.every((row) =>
        row.ids.includes('python'),
      ),
    ).toBe(true)
  })

  it('sorts combinations and respects the result limit', () => {
    const rows = getSkillCombinations(
      mainBundle(),
      'data_analyst',
      'technical',
      2,
      [],
      EMPTY_FILTER,
      2,
    )

    expect(rows).toHaveLength(2)
    expect(rows.map((row) => row.n)).toEqual([
      25,
      15,
    ])
  })

  it('counts each skill only once per job', () => {
    const bundle = bundleOf(
      jobs(30, ['python', 'python', 'sql'], {
        soft_skill_ids: ['sql'],
      }),
    )

    const rows = getSkillCombinations(
      bundle,
      'data_analyst',
      'technical',
    )

    expect(rows).toHaveLength(1)
    expect(rows[0]!.n).toBe(30)
    expect(rows[0]!.rate).toBe(1)
  })

  it('classifies skills using the catalog', () => {
    const bundle = bundleOf(
      jobs(30, ['python', 'teamwork'], {
        soft_skill_ids: [
          'sql',
          'communication',
        ],
      }),
    )

    const technical = getSkillCombinations(
      bundle,
      'data_analyst',
      'technical',
    )

    const soft = getSkillCombinations(
      bundle,
      'data_analyst',
      'soft',
    )

    expect(technical).toHaveLength(1)
    expect(technical[0]!.ids).toEqual([
      'python',
      'sql',
    ])

    expect(soft).toHaveLength(1)
    expect(soft[0]!.ids).toEqual([
      'communication',
      'teamwork',
    ])
  })

  it('excludes unknown skill ids', () => {
    const bundle = bundleOf(
      jobs(30, ['python', 'unknown_skill']),
    )

    expect(
      getSkillCombinations(
        bundle,
        'data_analyst',
        'technical',
      ),
    ).toEqual([])
  })

  it('rejects mixed-category selections', () => {
    expect(
      getSkillCombinations(
        mainBundle(),
        'data_analyst',
        'technical',
        2,
        ['teamwork'],
      ),
    ).toEqual([])
  })

  it('suppresses role samples below 20', () => {
    const bundle = bundleOf(
      jobs(19, ['python', 'sql']),
    )

    expect(
      getSkillCombinations(
        bundle,
        'data_analyst',
        'technical',
      ),
    ).toEqual([])
  })

  it('accepts exactly 20 analyzable jobs', () => {
    const bundle = bundleOf(
      jobs(20, ['python', 'sql']),
    )

    expect(
      getSkillCombinations(
        bundle,
        'data_analyst',
        'technical',
      )[0]!.n,
    ).toBe(20)
  })

  it('suppresses counts of four but accepts five', () => {
    const bundle = bundleOf([
      ...jobs(4, ['python', 'sql']),
      ...jobs(5, ['python', 'git']),
      ...jobs(21),
    ])

    const rows = getSkillCombinations(
      bundle,
      'data_analyst',
      'technical',
    )

    expect(rows).toHaveLength(1)
    expect(rows[0]!.ids).toEqual([
      'git',
      'python',
    ])
    expect(rows[0]!.n).toBe(5)
  })
})

// B2 — What to Learn Next

describe('B2 conditional skill recommendations', () => {
  it('calculates joint and overall rates', () => {
    const rows = getNextSkills(
      mainBundle(),
      'data_analyst',
      'technical',
      ['python'],
    )

    const sql = rows.find(
      (row) => row.id === 'sql',
    )

    expect(sql).toBeDefined()
    expect(sql!.n).toBe(25)
    expect(sql!.d).toBe(50)

    expect(sql!.rate).toBeCloseTo(
      25 / 50,
      10,
    )

    expect(sql!.overallRate).toBeCloseTo(
      30 / 50,
      10,
    )

    expect(sql!.basis).toBe('joint')
  })

  it('ranks by conditional frequency', () => {
    const rows = getNextSkills(
      mainBundle(),
      'data_analyst',
      'technical',
      ['python'],
    )

    expect(rows.map((row) => row.id)).toEqual([
      'sql',
      'git',
      'excel',
    ])
  })

  it('does not recommend already selected skills', () => {
    const rows = getNextSkills(
      mainBundle(),
      'data_analyst',
      'technical',
      ['python'],
    )

    expect(
      rows.some((row) => row.id === 'python'),
    ).toBe(false)
  })

  it('requires every selected skill', () => {
    const bundle = bundleOf([
      ...jobs(20, ['python', 'sql', 'git']),
      ...jobs(10, ['python', 'sql']),
      ...jobs(10, ['python', 'git']),
      ...jobs(10),
    ])

    const rows = getNextSkills(
      bundle,
      'data_analyst',
      'technical',
      ['python', 'sql'],
    )

    expect(rows).toHaveLength(1)

    expect(rows[0]).toMatchObject({
      id: 'git',
      n: 20,
      d: 50,
    })

    expect(
      rows[0]!.rate,
    ).toBeCloseTo(20 / 50, 10)

    expect(
      rows[0]!.overallRate,
    ).toBeCloseTo(30 / 50, 10)
  })

  it('deduplicates selected skills', () => {
    const bundle = mainBundle()

    expect(
      getNextSkills(
        bundle,
        'data_analyst',
        'technical',
        ['python', 'python'],
      ),
    ).toEqual(
      getNextSkills(
        bundle,
        'data_analyst',
        'technical',
        ['python'],
      ),
    )
  })

  it('returns no recommendations for empty selection', () => {
    expect(
      getNextSkills(
        mainBundle(),
        'data_analyst',
        'technical',
        [],
      ),
    ).toEqual([])
  })

  it('allows joint counts above five even when selected subset is below twenty', () => {
    const bundle = bundleOf([...jobs(19, ['python', 'sql']), ...jobs(21)])
    expect(getNextSkills(bundle, 'data_analyst', 'technical', ['python'])[0]).toMatchObject({id:'sql', n:19, d:40, basis:'joint'})
  })
  it('falls back to popular skills when no joint count reaches five', () => {
    const bundle = bundleOf([...jobs(4, ['python','sql']), ...jobs(16,['git'])])
    expect(getNextSkills(bundle, 'data_analyst', 'technical', ['python'])[0]).toMatchObject({id:'git', n:16, d:20, basis:'popular'})
  })
  it('accepts exactly 20 matching postings for conditional analysis', () => {
    const bundle = bundleOf([
      ...jobs(5, ['python', 'sql']),
      ...jobs(15, ['python']),
    ])
    expect(getNextSkills(bundle, 'data_analyst', 'technical', ['python'])[0]).toMatchObject({ id: 'sql', n: 5, d: 20 })
  })

  it('suppresses recommendation counts below five', () => {
    const bundle = bundleOf([
      ...jobs(4, ['python', 'sql']),
      ...jobs(5, ['python', 'git']),
      ...jobs(21, ['python']),
    ])

    const rows = getNextSkills(
      bundle,
      'data_analyst',
      'technical',
      ['python'],
    )

    expect(rows).toHaveLength(1)
    expect(rows[0]!.id).toBe('git')
    expect(rows[0]!.n).toBe(5)
  })
})

// B3 — Career Discovery

describe('B3 career discovery', () => {
  it('calculates the exact overlap distribution', () => {
    const bundle = mainBundle()

    const rows = getOverlapDistribution(
      bundle.market_jobs,
      ['python', 'sql'],
      'technical',
      bundle,
    )

    expect(rows).toEqual([
      {
        matchedSkills: 0,
        n: 10,
        rate: 0.2,
      },
      {
        matchedSkills: 1,
        n: 15,
        rate: 0.3,
      },
      {
        matchedSkills: 2,
        n: 25,
        rate: 0.5,
      },
    ])

    expect(
      rows.reduce(
        (sum, row) => sum + (row.rate ?? 0),
        0,
      ),
    ).toBeCloseTo(1, 10)
  })

  it('uses independent denominators for each career', () => {
    const bundle = bundleOf([
      ...mainBundle().market_jobs,
      ...jobs(10, ['python', 'sql'], {
        role_id: 'business_analyst',
      }),
      ...jobs(10, ['python'], {
        role_id: 'business_analyst',
      }),
      ...jobs(20, [], {
        role_id: 'business_analyst',
      }),
    ])

    const rows = discoverCareers(
      bundle,
      'technical',
      ['python', 'sql'],
    )

    expect(rows).toHaveLength(
      CANONICAL_ROLE_IDS.length - RETIRED_ROLE_IDS.length,
    )

    expect(rows[0]).toMatchObject({
      roleId: 'data_analyst',
      d: 50,
      status: 'ready',
      fullCount: 25,
      fullRate: 0.5,
    })

    const business = rows.find(
      (row) =>
        row.roleId === 'business_analyst',
    )

    expect(business).toMatchObject({
      d: 40,
      status: 'ready',
      fullCount: 10,
      fullRate: 0.25,
      anyRate: 0.5,
    })
  })

  it('distinguishes true zero from missing data', () => {
    const bundle = bundleOf(
      jobs(30, ['python']),
    )

    const rows = discoverCareers(
      bundle,
      'technical',
      ['python', 'sql'],
    )

    const data = rows.find(
      (row) => row.roleId === 'data_analyst',
    )

    const software = rows.find(
      (row) =>
        row.roleId === 'software_developer',
    )

    expect(data).toMatchObject({
      status: 'ready',
      fullCount: 0,
      fullRate: 0,
      anyRate: 1,
    })

    expect(software).toMatchObject({
      status: 'insufficient',
      d: 0,
      fullCount: null,
      fullRate: null,
      anyRate: null,
    })
  })

  it('suppresses the entire distribution for small cells', () => {
    const bundle = bundleOf([
      ...jobs(4, ['python', 'sql']),
      ...jobs(10, ['python']),
      ...jobs(16),
    ])

    const rows = discoverCareers(
      bundle,
      'technical',
      ['python', 'sql'],
    )

    const data = rows.find(
      (row) => row.roleId === 'data_analyst',
    )

    expect(data).toMatchObject({
      status: 'ready',
      fullCount: null,
      fullRate: null,
      anyRate: null,
    })

    expect(data!.skillCounts).toEqual([{id:'python',n:14,rate:14/30},{id:'sql',n:4,rate:4/30}])
    expect(
      data!.distribution.every(
        (row) =>
          row.n === null && row.rate === null,
      ),
    ).toBe(true)
  })

  it('rejects unknown selected skills', () => {
    expect(
      discoverCareers(
        mainBundle(),
        'technical',
        ['unknown_skill'],
      ),
    ).toEqual([])
  })
})