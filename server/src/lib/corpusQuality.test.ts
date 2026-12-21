import { describe, expect, it } from 'bun:test'
import {
  MIN_YOUTUBE_VIEWS,
  assessSourceQuality,
  classifyCredibilityTier,
  formatRejectionReason,
  isAllowlistedChannel,
  isNearDuplicateTitle,
  selectUniqueSources,
  sourceCredibilityScore,
  titleSimilarity,
  type QualitySourceFields,
} from './corpusQuality'

type TestSource = QualitySourceFields & { id: number }

function source(overrides: QualitySourceFields = {}): QualitySourceFields {
  return {
    platform: 'web',
    url: 'https://example.com/quantum-error-correction',
    title: 'Quantum error correction milestone',
    raw_text:
      'Researchers report a fault-tolerant quantum computing experiment using superconducting qubits and entanglement.',
    channel_title: null,
    view_count: null,
    like_count: null,
    comment_count: null,
    relevance_confidence: 0.9,
    is_thailand_related: 1,
    ...overrides,
  }
}

function row(id: number, overrides: QualitySourceFields = {}): TestSource {
  return {
    id,
    platform: 'youtube',
    url: `https://www.youtube.com/watch?v=${id}`,
    title: 'Quantum source',
    relevance_confidence: 0.5,
    ...overrides,
  }
}

describe('assessSourceQuality', () => {
  it('accepts a clean quantum technology source', () => {
    const result = assessSourceQuality(source())

    expect(result.accepted).toBe(true)
    expect(result.reasons).toEqual([])
    expect(result.primaryReason).toBeNull()
    expect(result.rejectionReason).toBeNull()
  })

  it('rejects crypto and Bitcoin sensationalism', () => {
    const result = assessSourceQuality(
      source({
        title: 'Bitcoin price prediction: crypto millionaire reveals next pump',
        raw_text:
          'Bitcoin and altcoin traders expect a massive pump as cryptocurrency markets rally.',
      }),
    )

    expect(result.accepted).toBe(false)
    expect(result.reasons).toContain('off_topic_crypto')
    expect(result.primaryReason).toBe('off_topic_crypto')
    expect(result.rejectionReason).toBe('quality_gate:off_topic_crypto')
  })

  it('allows NIST and post-quantum cryptography research', () => {
    const result = assessSourceQuality(
      source({
        title: 'NIST publishes post-quantum cryptography standards',
        raw_text:
          'NIST released FIPS 203, FIPS 204 and FIPS 205 specifying ML-KEM, ML-DSA and SLH-DSA for post-quantum encryption.',
      }),
    )

    expect(result.accepted).toBe(true)
    expect(result.reasons).toEqual([])
    expect(result.rejectionReason).toBeNull()
  })

  it('rejects pseudoscience and lifestyle content', () => {
    const coffee = assessSourceQuality(
      source({
        title: 'กาแฟควอนตัม สูตรลับความมั่งคั่ง',
        raw_text: 'กาแฟควอนตัมช่วยปลุกพลังจักรวาลและดึงดูดความมั่งคั่ง',
      }),
    )
    const manifestation = assessSourceQuality(
      source({
        title: 'Quantum manifestation and abundance coaching',
        raw_text:
          'Use quantum manifestation and the law of attraction to raise your vibrational energy.',
      }),
    )

    expect(coffee.accepted).toBe(false)
    expect(coffee.reasons).toContain('pseudoscience_lifestyle')
    expect(manifestation.accepted).toBe(false)
    expect(manifestation.reasons).toContain('pseudoscience_lifestyle')
  })

  it('rejects sci-fi and multiverse entertainment', () => {
    const result = assessSourceQuality(
      source({
        title: 'Movie trailer: quantum multiverse and time travel explained',
        raw_text:
          'A sci-fi film about wormholes, parallel worlds and a warp drive portal.',
      }),
    )

    expect(result.accepted).toBe(false)
    expect(result.reasons).toContain('sci_fi_entertainment')
  })

  it('rejects low-effort Shorts on normal channels but allows allowlisted academic and news channels', () => {
    const shortFields: QualitySourceFields = {
      platform: 'youtube',
      title: 'Quantum computing in 60 seconds #Shorts',
      raw_text:
        'A quick quantum computing explainer covering qubits and entanglement.',
      url: 'https://www.youtube.com/shorts/abc123',
      view_count: 5000,
    }

    const normal = assessSourceQuality(
      source({ ...shortFields, channel_title: 'Daily Tech Clips' }),
    )
    const allowlisted = assessSourceQuality(
      source({
        ...shortFields,
        channel_title: 'MIT Department of Physics',
      }),
    )

    expect(isAllowlistedChannel('Daily Tech Clips')).toBe(false)
    expect(isAllowlistedChannel('MIT Department of Physics')).toBe(true)
    expect(normal.accepted).toBe(false)
    expect(normal.reasons).toContain('low_effort_shorts')
    expect(allowlisted.accepted).toBe(true)
    expect(allowlisted.reasons).toEqual([])
  })

  it('rejects low-view YouTube videos on normal channels but allows allowlisted academic and news channels', () => {
    const lowViewFields: QualitySourceFields = {
      platform: 'youtube',
      title: 'Quantum computing explained',
      raw_text:
        'An introduction to quantum computing, qubits and entanglement.',
      url: 'https://www.youtube.com/watch?v=lowviews',
      view_count: MIN_YOUTUBE_VIEWS - 1,
    }

    const normal = assessSourceQuality(
      source({ ...lowViewFields, channel_title: 'Curious Learner' }),
    )
    const allowlisted = assessSourceQuality(
      source({ ...lowViewFields, channel_title: 'Nature News' }),
    )

    expect(normal.accepted).toBe(false)
    expect(normal.primaryReason).toBe('youtube_low_views')
    expect(normal.reasons).toContain('youtube_low_views')
    expect(allowlisted.accepted).toBe(true)
    expect(allowlisted.reasons).toEqual([])
  })

  it('rejects off-topic content with no quantum terms', () => {
    const result = assessSourceQuality(
      source({
        title: 'How to bake sourdough bread at home',
        raw_text:
          'Mix flour, salt and water, then let the dough rise before baking.',
      }),
    )

    expect(result.accepted).toBe(false)
    expect(result.reasons).toEqual(['not_quantum_tech'])
    expect(result.rejectionReason).toBe('quality_gate:not_quantum_tech')
  })

  it('rejects Shorts from Tier 2 allowlisted media channels while allowing Tier 1 institutional channels', () => {
    const shortFields: QualitySourceFields = {
      platform: 'youtube',
      title: 'Quantum computing in 60 seconds #Shorts',
      raw_text:
        'A quick quantum computing explainer covering qubits and entanglement.',
      url: 'https://www.youtube.com/shorts/tier-two',
      view_count: 50000,
    }

    const media = assessSourceQuality(
      source({ ...shortFields, channel_title: 'Blognone' }),
    )
    const institution = assessSourceQuality(
      source({ ...shortFields, channel_title: 'MIT Department of Physics' }),
    )

    expect(media.accepted).toBe(false)
    expect(media.reasons).toContain('low_effort_shorts')
    expect(classifyCredibilityTier({ platform: 'youtube', channel_title: 'Blognone' }).tier).toBe(2)
    expect(institution.accepted).toBe(true)
    expect(institution.reasons).toEqual([])
  })

  it('rejects Bitcoin and hack-in-seconds clickbait even with quantum and Google mentions', () => {
    const bitcoinDead = assessSourceQuality(
      source({
        platform: 'manual_seed',
        title: 'Bitcoin ตาย! Google quantum computing แฮกใน 5 วินาที',
        raw_text:
          'Google quantum computer breakthrough will hack Bitcoin in 5 seconds as post-quantum cryptography arrives; crypto price collapses.',
      }),
    )
    const cryptoPrice = assessSourceQuality(
      source({
        title: 'Bitcoin price prediction with Google quantum computing',
        raw_text:
          'Analysts say Google quantum computing news could move Bitcoin price and crypto markets.',
      }),
    )
    const hackSeconds = assessSourceQuality(
      source({
        platform: 'youtube',
        channel_title: 'Daily Tech Clips',
        url: 'https://www.youtube.com/watch?v=hack',
        view_count: 100000,
        title: 'Google quantum computer แฮกใน 5 วินาที',
        raw_text:
          'Google quantum computing and qubits used to แฮก encryption in 5 seconds.',
      }),
    )

    expect(bitcoinDead.accepted).toBe(false)
    expect(bitcoinDead.reasons).toContain('off_topic_crypto')
    expect(bitcoinDead.primaryReason).toBe('off_topic_crypto')
    expect(cryptoPrice.accepted).toBe(false)
    expect(cryptoPrice.reasons).toContain('off_topic_crypto')
    expect(hackSeconds.accepted).toBe(false)
    expect(hackSeconds.reasons).toContain('spam_clickbait')
  })

  it('allows genuine post-quantum cryptography research on Tier 1 and Tier 2 sources but rejects Tier 3 crypto mentions', () => {
    const fields: QualitySourceFields = {
      title: 'Post-quantum cryptography migration for Bitcoin wallets',
      raw_text:
        'NIST FIPS 203 ML-KEM and ML-DSA post-quantum encryption can protect cryptocurrency wallets and Bitcoin keys against quantum attacks.',
    }

    const institutional = assessSourceQuality(
      source({ ...fields, platform: 'manual_seed' }),
    )
    const verifiedMedia = assessSourceQuality(
      source({ ...fields, url: 'https://www.blognone.com/node/pqc' }),
    )
    const community = assessSourceQuality(
      source({
        ...fields,
        platform: 'web',
        url: 'https://unknown-blog.example/pqc',
      }),
    )

    expect(institutional.accepted).toBe(true)
    expect(institutional.reasons).toEqual([])
    expect(verifiedMedia.accepted).toBe(true)
    expect(verifiedMedia.reasons).toEqual([])
    expect(community.accepted).toBe(false)
    expect(community.reasons).toContain('off_topic_crypto')
  })

  it('rejects tangential economy and ASEAN news that only mentions quantum in passing', () => {
    const result = assessSourceQuality(
      source({
        platform: 'web',
        url: 'https://www.reuters.com/markets/asean-outlook-2025',
        title: 'ASEAN economies set for steady growth as trade recovers',
        raw_text:
          'Southeast Asian economies and ASEAN trade ministers discussed GDP growth, inflation, exports and tourism; a brief mention of quantum technology appeared in the closing statement.',
      }),
    )

    expect(result.accepted).toBe(false)
    expect(result.reasons).toContain('not_quantum_tech')
    expect(result.primaryReason).toBe('not_quantum_tech')
  })

  it('enforces stricter view and strong-signal thresholds on non-allowlisted YouTube channels', () => {
    const base: QualitySourceFields = {
      platform: 'youtube',
      channel_title: 'Random Quantum Channel',
      url: 'https://www.youtube.com/watch?v=views',
      title: 'Quantum computing explained',
      raw_text:
        'An introduction to quantum computing, qubits and entanglement.',
    }

    const below = assessSourceQuality(source({ ...base, view_count: 999 }))
    const atThreshold = assessSourceQuality(
      source({ ...base, view_count: 1000 }),
    )
    const weak = assessSourceQuality(
      source({
        platform: 'youtube',
        channel_title: 'Random Quantum Channel',
        url: 'https://www.youtube.com/watch?v=weak',
        view_count: 50000,
        title: 'Quantum news roundup',
        raw_text: "A brief mention of quantum in today's news update.",
      }),
    )

    expect(below.accepted).toBe(false)
    expect(below.primaryReason).toBe('youtube_low_views')
    expect(atThreshold.accepted).toBe(true)
    expect(weak.accepted).toBe(false)
    expect(weak.reasons).toContain('not_quantum_tech')
    expect(weak.primaryReason).toBe('not_quantum_tech')
  })

  it('formats rejection reasons consistently', () => {
    expect(formatRejectionReason('duplicate_title')).toBe(
      'quality_gate:duplicate_title',
    )
  })
})

describe('classifyCredibilityTier', () => {
  it('classifies manual seeds, institutional domains, and institutional channels as tier 1', () => {
    expect(
      classifyCredibilityTier({
        platform: 'manual_seed',
        url: 'https://example.com/seed',
      }),
    ).toEqual({
      tier: 1,
      tierKey: 'institutional',
      reason: 'manual_seed',
    })

    const chula = classifyCredibilityTier({
      platform: 'web',
      url: 'https://www.chula.ac.th/quantum',
    })
    expect(chula.tier).toBe(1)
    expect(chula.tierKey).toBe('institutional')
    expect(chula.reason).toContain('institutional_domain')

    expect(
      classifyCredibilityTier({
        platform: 'web',
        url: 'https://research.ibm.com/quantum',
      }).tier,
    ).toBe(1)
    expect(
      classifyCredibilityTier({
        platform: 'web',
        url: 'https://sq2.chula.ac.th/',
      }).tier,
    ).toBe(1)
    expect(
      classifyCredibilityTier({
        platform: 'youtube',
        url: 'https://www.youtube.com/watch?v=abc',
        channel_title: 'MIT Department of Physics',
      }),
    ).toEqual({
      tier: 1,
      tierKey: 'institutional',
      reason: 'institutional_youtube_channel',
    })
  })

  it('classifies verified media domains and allowlisted channels as tier 2', () => {
    const blognone = classifyCredibilityTier({
      platform: 'web',
      url: 'https://www.blognone.com/node/123',
    })
    expect(blognone.tier).toBe(2)
    expect(blognone.tierKey).toBe('verified_media')
    expect(blognone.reason).toContain('verified_media_domain')
    expect(
      classifyCredibilityTier({
        platform: 'web',
        url: 'https://www.thaipbs.or.th/news/1',
      }).tier,
    ).toBe(2)
    expect(
      classifyCredibilityTier({
        platform: 'web',
        url: 'https://reuters.com/technology/quantum',
      }).tier,
    ).toBe(2)
    expect(
      classifyCredibilityTier({
        platform: 'youtube',
        url: 'https://www.youtube.com/watch?v=abc',
        channel_title: 'Blognone',
      }),
    ).toEqual({
      tier: 2,
      tierKey: 'verified_media',
      reason: 'allowlisted_youtube_channel',
    })
  })

  it('classifies unknown sources as tier 3 and ignores lookalike domains and invalid URLs', () => {
    expect(
      classifyCredibilityTier({
        platform: 'web',
        url: 'https://evil-ibm.com/quantum',
      }),
    ).toEqual({
      tier: 3,
      tierKey: 'community',
      reason: 'community_source',
    })
    expect(
      classifyCredibilityTier({
        platform: 'web',
        url: 'https://ibm.com.evil.example/quantum',
      }).tier,
    ).toBe(3)
    expect(
      classifyCredibilityTier({
        platform: 'web',
        url: 'not a valid url',
      }).tier,
    ).toBe(3)
    expect(
      classifyCredibilityTier({
        platform: 'youtube',
        url: 'https://www.youtube.com/watch?v=abc',
        channel_title: 'Random Creator',
      }).tier,
    ).toBe(3)
    expect(
      classifyCredibilityTier({
        platform: 'community',
        url: 'https://example.com/post',
      }).tier,
    ).toBe(3)
  })
})

describe('title deduplication', () => {
  it('marks exact and near-identical same-channel title duplicates and keeps the strongest source', () => {
    const exactTitle = 'Quantum computing breakthrough announced by researchers'
    const nearTitle =
      'Quantum computing breakthrough announced by researchers in lab'

    expect(titleSimilarity(exactTitle, nearTitle)).toBeGreaterThanOrEqual(0.82)
    expect(isNearDuplicateTitle(exactTitle, nearTitle)).toBe(true)

    const weakExact = row(1, {
      channel_title: 'Siam Quantum',
      title: exactTitle,
      relevance_confidence: 0.5,
      view_count: 200,
      like_count: 5,
      comment_count: 1,
    })
    const strongExact = row(2, {
      channel_title: 'Siam Quantum',
      title: exactTitle,
      relevance_confidence: 0.9,
      view_count: 5000,
      like_count: 250,
      comment_count: 20,
    })
    const weakNear = row(3, {
      channel_title: 'Siam Quantum',
      title: nearTitle,
      relevance_confidence: 0.8,
      view_count: 900,
      like_count: 40,
      comment_count: 5,
    })

    expect(sourceCredibilityScore(strongExact)).toBeGreaterThan(
      sourceCredibilityScore(weakExact),
    )

    const { kept, duplicates } = selectUniqueSources([
      weakExact,
      strongExact,
      weakNear,
    ])

    expect(kept.map((item) => item.id)).toEqual([2])
    expect(duplicates.map((item) => item.id).sort((a, b) => a - b)).toEqual([
      1, 3,
    ])
  })

  it('keeps distinct numbered episodes such as EP8.5 and EP8.6', () => {
    const first = 'Quantum Computing EP8.5: Error Correction'
    const second = 'Quantum Computing EP8.6: Error Correction'

    expect(isNearDuplicateTitle(first, second)).toBe(false)

    const { kept, duplicates } = selectUniqueSources([
      row(1, {
        channel_title: 'Quantum Podcast',
        title: first,
        relevance_confidence: 0.9,
        view_count: 5000,
      }),
      row(2, {
        channel_title: 'Quantum Podcast',
        title: second,
        relevance_confidence: 0.85,
        view_count: 4000,
      }),
    ])

    expect(kept.map((item) => item.id).sort((a, b) => a - b)).toEqual([1, 2])
    expect(duplicates).toEqual([])
  })

  it('detects exact duplicates for GDELT rows with empty channels', () => {
    const title = 'Thailand launches quantum computing research center'

    const { kept, duplicates } = selectUniqueSources([
      row(1, {
        platform: 'gdelt',
        url: 'https://example.com/gdelt-1',
        channel_title: null,
        title,
        relevance_confidence: 0.9,
      }),
      row(2, {
        platform: 'gdelt',
        url: 'https://example.com/gdelt-2',
        channel_title: '',
        title,
        relevance_confidence: 0.8,
      }),
      row(3, {
        platform: 'gdelt',
        url: 'https://example.com/gdelt-3',
        channel_title: null,
        title: 'Quantum sensors improve navigation without GPS',
        relevance_confidence: 0.7,
      }),
    ])

    expect(kept.map((item) => item.id)).toEqual([1, 3])
    expect(duplicates.map((item) => item.id)).toEqual([2])
  })
})
