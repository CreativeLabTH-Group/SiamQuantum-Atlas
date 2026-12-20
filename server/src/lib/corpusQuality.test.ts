import { describe, expect, it } from 'bun:test'
import {
  MIN_YOUTUBE_VIEWS,
  assessSourceQuality,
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

  it('formats rejection reasons consistently', () => {
    expect(formatRejectionReason('duplicate_title')).toBe(
      'quality_gate:duplicate_title',
    )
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
