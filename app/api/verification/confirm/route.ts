import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json(
    {
      message: 'This verification method has been retired.'
    },
    { status: 410 }
  );
}