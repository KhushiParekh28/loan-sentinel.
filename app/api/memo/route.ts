import { NextRequest, NextResponse } from 'next/server'
import { GoogleGenAI, Type } from '@google/genai'

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY is not configured on the server.' },
        { status: 500 }
      )
    }

    const payload = await request.json()
    if (!payload || typeof payload !== 'object') {
      return NextResponse.json(
        { error: 'Invalid portfolio metrics payload.' },
        { status: 400 }
      )
    }

    const ai = new GoogleGenAI({ apiKey })

    const prompt = `You are a Senior Credit Risk & Loan Security Officer preparing an executive Credit Committee Risk Memo.

Analyze ONLY the aggregated portfolio metrics, grade-level default breakdown, purpose concentration, and raw CSV data-health diagnostics provided in the JSON below.

STRICT ANALYTICAL RULES:
1. Ground every dollar figure, percentage, and count strictly in the provided data. Never invent or extrapolate figures not present in the input.
2. Flag any data-quality issues (high missingness, duplicate rows, or IQR outliers) if present in the EDA diagnostics, as they affect underwriting confidence.
3. Provide 3 concrete, actionable underwriting policy recommendations tied directly to the highest-risk segments in the data.

PORTFOLIO & EDA METRICS (JSON):
${JSON.stringify(payload, null, 2)}`

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: prompt,
      config: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            healthSummary: {
              type: Type.STRING,
              description:
                'Executive 2-3 sentence summary of overall portfolio exposure (EAD), default rate, expected loss, and data quality.',
            },
            vulnerabilities: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                '3-4 specific concentration vulnerabilities across credit grades, loan purposes, DTI/rate profiles, or EDA anomalies.',
            },
            recommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  action: { type: Type.STRING },
                  expectedImpact: { type: Type.STRING },
                },
                required: ['title', 'action', 'expectedImpact'],
              },
              description:
                '3 actionable underwriting or pricing policy recommendations for the Credit Committee.',
            },
            markdownMemo: {
              type: Type.STRING,
              description:
                'Full formatted Markdown credit risk memo ready for copy/export.',
            },
          },
          required: [
            'healthSummary',
            'vulnerabilities',
            'recommendations',
            'markdownMemo',
          ],
        },
      },
    })

    const rawText = response.text
    if (!rawText) {
      throw new Error('Empty response received from Gemini.')
    }

    const parsed = JSON.parse(rawText)

    // Return both structured fields and top-level aliases so any UI consumer renders cleanly
    return NextResponse.json({
      ...parsed,
      memo: parsed.markdownMemo,
      source: 'gemini-live',
    })
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Failed to generate AI credit memo.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}