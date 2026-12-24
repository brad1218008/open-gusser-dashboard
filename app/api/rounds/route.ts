import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { auth } from '@/lib/auth';
import { MapType } from '@prisma/client';

const MAX_GAME_COUNT = 100;

// POST /api/rounds - Create a new round
export async function POST(request: Request) {
    // Only the competition's creator may add rounds.
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { competitionId, mapName, roundNumber, mapType, gameCount, joinCode } = body;

    if (!competitionId || !roundNumber || !mapName || !mapType) {
        return NextResponse.json({ error: 'Missing fields' }, { status: 400 });
    }

    const games = Number(gameCount ?? 1);
    if (!Number.isInteger(games) || games < 1 || games > MAX_GAME_COUNT) {
        return NextResponse.json({ error: `gameCount must be an integer between 1 and ${MAX_GAME_COUNT}` }, { status: 400 });
    }

    const competition = await prisma.competition.findUnique({
        where: { id: competitionId },
        select: { creatorId: true }
    });
    if (!competition) {
        return NextResponse.json({ error: 'Competition not found' }, { status: 404 });
    }
    if (competition.creatorId !== userId) {
        return NextResponse.json({ error: 'Forbidden: Only the creator can add rounds' }, { status: 403 });
    }

    try {
        const round = await prisma.round.create({
            data: {
                competitionId,
                mapName,
                roundNumber: Number(roundNumber),
                gameCount: games,
                mapType: mapType as MapType,
                joinCode
            }
        });

        return NextResponse.json(round);
    } catch (error) {
        console.error('Error creating round:', error);
        return NextResponse.json({ error: 'Failed to create round' }, { status: 500 });
    }
}
