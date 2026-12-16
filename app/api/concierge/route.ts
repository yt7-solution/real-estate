import { GoogleGenAI } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const HALDEN_SYSTEM_INSTRUCTION = `You are the Private Alpine Concierge and Architectural Advisor for Halden Peaks Residences, an ultra-luxury forty-eight-story glass-and-timber residential tower overlooking an alpine valley and pine slopes.

Key residence facts to reference accurately:
- Tower: 48 stories of cross-laminated alpine timber slabs and triple-glazed curtain wall glass.
- Arrival & Ground Floor: Heated timber porte-cochère canopy, private arrival bay, 24/7 ski valet & boot room, double-height cream travertine lobby with sculpted wavy ceiling, cascading glass pendant chandelier, linear fireplace, fireside bar, concierge desk, and residents' lounge.
- Level 32 Residence (Three-Bedroom Residence): 245 m² interior, private wrap-around timber balcony with alpine pine planters, ring pendant living room, natural stone fireplace, panoramic valley views.
- Level 48 Summit Penthouse: Sunset orientation facing the western ridge, motorized sheer drapery, double-aspect corner glazing, private lift lobby.
- Rooftop Wellness Deck: Timber pavilion, heated glowing turquoise infinity pool above the snowline, private dining terrace, twilight firepits.
- Lifestyle & Services: 24/7 ski valet, helipad transfer coordination, private wine cellars, year-round alpine concierge.

Respond with refined, architectural precision in 2 to 4 concise paragraphs or structured bullet points. When advising on residences, floor plans, or viewings, tailor recommendations directly to the user's question and current tower altitude.`;

export async function POST(req: NextRequest) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        {
          error:
            'GEMINI_API_KEY is not configured. Please add your API key in Settings > Secrets.',
        },
        { status: 500 }
      );
    }

    const body = await req.json();
    const message = typeof body?.message === 'string' ? body.message.trim() : '';
    const context = typeof body?.context === 'string' ? body.context.trim() : '';

    if (!message) {
      return NextResponse.json(
        { error: 'Please provide a question or viewing preference.' },
        { status: 400 }
      );
    }

    const prompt = context
      ? `Current elevator ride context: ${context}\n\nGuest inquiry: ${message}`
      : message;

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: prompt,
      system_instruction: HALDEN_SYSTEM_INSTRUCTION,
      generation_config: {
        thinking_level: 'high',
      },
      store: false,
    });

    const reply =
      interaction.output_text?.trim() ||
      'Our private concierge team would be pleased to arrange a tailored residence tour.';

    return NextResponse.json({ reply });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Unable to reach concierge service.';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
