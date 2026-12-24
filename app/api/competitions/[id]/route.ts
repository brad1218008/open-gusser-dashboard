import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { auth } from '@/lib/auth';

export async function DELETE(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id } = await params;

    // Identity comes from the authenticated session, never from the request body.
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        // Check if user is the creator
        const competition = await prisma.competition.findUnique({
            where: { id },
            select: { creatorId: true }
        });

        if (!competition) {
            return NextResponse.json({ error: 'Competition not found' }, { status: 404 });
        }

        if (competition.creatorId !== userId) {
            return NextResponse.json({ error: 'Forbidden: Only the creator can delete this competition' }, { status: 403 });
        }

        await prisma.$transaction(async (tx: any) => {
            // Delete scores for all rounds of this competition
            const rounds = await tx.round.findMany({ where: { competitionId: id }, select: { id: true } });
            const roundIds = rounds.map((r: any) => r.id);

            if (roundIds.length > 0) {
                await tx.score.deleteMany({ where: { roundId: { in: roundIds } } });
            }

            await tx.round.deleteMany({ where: { competitionId: id } });
            await tx.competitionPlayer.deleteMany({ where: { competitionId: id } });
            await tx.competition.delete({ where: { id } });
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting competition:', error);
        return NextResponse.json({ error: 'Failed to delete competition' }, { status: 500 });
    }
}

export async function PATCH(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id } = await params;

    // Identity comes from the authenticated session, never from the request body.
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { status } = body;

    try {
        // Check if user is the creator
        const competition = await prisma.competition.findUnique({
            where: { id },
            select: { creatorId: true }
        });

        if (!competition) {
            return NextResponse.json({ error: 'Competition not found' }, { status: 404 });
        }

        if (competition.creatorId !== userId) {
            return NextResponse.json({ error: 'Forbidden: Only the creator can update this competition' }, { status: 403 });
        }

        const updatedCompetition = await prisma.competition.update({
            where: { id },
            data: { status }
        });

        // Broadcast update if status changed
        const io = (global as any).io;
        if (io) {
            io.to(`competition-${id}`).emit('competition-update', {
                type: 'STATUS_CHANGE',
                status,
                competitionId: id
            });
        }

        return NextResponse.json(updatedCompetition);
    } catch (error) {
        console.error('Error updating competition:', error);
        return NextResponse.json({ error: 'Failed to update competition' }, { status: 500 });
    }
}
