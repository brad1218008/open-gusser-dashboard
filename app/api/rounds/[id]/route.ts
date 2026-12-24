import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { auth } from '@/lib/auth';
import { MapType } from '@prisma/client';

const MAX_GAME_COUNT = 100;

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;

    // Only the creator of the round's competition may edit it.
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { mapName, mapType, gameCount, joinCode } = body;

    if (!mapName || !mapType || !gameCount) {
        return NextResponse.json({ error: 'Missing fields' }, { status: 400 });
    }

    const games = Number(gameCount);
    if (!Number.isInteger(games) || games < 1 || games > MAX_GAME_COUNT) {
        return NextResponse.json({ error: `gameCount must be an integer between 1 and ${MAX_GAME_COUNT}` }, { status: 400 });
    }

    const existing = await prisma.round.findUnique({
        where: { id },
        select: { competition: { select: { creatorId: true } } }
    });
    if (!existing) {
        return NextResponse.json({ error: 'Round not found' }, { status: 404 });
    }
    if (existing.competition.creatorId !== userId) {
        return NextResponse.json({ error: 'Forbidden: Only the creator can edit this round' }, { status: 403 });
    }

    try {
        const round = await prisma.round.update({
            where: { id },
            data: {
                mapName,
                mapType: mapType as MapType,
                gameCount: games,
                joinCode
            }
        });

        return NextResponse.json(round);
    } catch (error) {
        console.error('Error updating round:', error);
        return NextResponse.json({ error: 'Failed to update round' }, { status: 500 });
    }
}
