// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React, {useCallback, useEffect, useRef, useState} from 'react';
import {FormattedMessage} from 'react-intl';

import './snake_game.scss';

const GRID = 20;
const CELL = 16;
const CANVAS = GRID * CELL;
const TICK_MS = 110;

type Point = {x: number; y: number};
type Direction = 'up' | 'down' | 'left' | 'right';

const OPPOSITE: Record<Direction, Direction> = {
    up: 'down',
    down: 'up',
    left: 'right',
    right: 'left',
};

const DIRECTION_KEYS: Record<string, Direction> = {
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
    w: 'up',
    s: 'down',
    a: 'left',
    d: 'right',
};

const randomFood = (snake: Point[]): Point => {
    while (true) {
        const food = {
            x: Math.floor(Math.random() * GRID),
            y: Math.floor(Math.random() * GRID),
        };
        if (!snake.some((p) => p.x === food.x && p.y === food.y)) {
            return food;
        }
    }
};

const initialSnake = (): Point[] => [
    {x: 9, y: 10},
    {x: 8, y: 10},
    {x: 7, y: 10},
];

const strokePath = (ctx: CanvasRenderingContext2D, points: Point[], color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const point of points) {
        ctx.lineTo(point.x, point.y);
    }
    ctx.stroke();
};

const midpoint = (a: Point, b: Point): Point => ({x: (a.x + b.x) / 2, y: (a.y + b.y) / 2});

// Food colors are fixed rather than themed: a hotdog in the theme's button
// color stops reading as a hotdog.
const drawHotdog = (ctx: CanvasRenderingContext2D, snake: Point[]) => {
    const centers = snake.map((p) => ({x: (p.x + 0.5) * CELL, y: (p.y + 0.5) * CELL}));
    const last = centers.length - 1;

    // The bun stops half a cell short at each end so the sausage pokes out.
    const bun = [
        midpoint(centers[0], centers[1]),
        ...centers.slice(1, -1),
        midpoint(centers[last - 1], centers[last]),
    ];

    // Neighboring cells always differ in parity, so this zigzags along the body
    // and stays put on the board as the hotdog moves.
    const mustard = snake.map((p, i) => {
        const offset = (p.x + p.y) % 2 === 0 ? 2 : -2;
        return {x: centers[i].x + offset, y: centers[i].y + offset};
    });

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    strokePath(ctx, bun, '#d9a05b', CELL - 2);
    strokePath(ctx, centers, '#a63c24', CELL / 2);
    strokePath(ctx, mustard, '#ffd23f', 2);
};

type Props = {
    onClose: () => void;
};

const SnakeGame = ({onClose}: Props) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [score, setScore] = useState(0);
    const [gameOver, setGameOver] = useState(false);
    const [round, setRound] = useState(0);

    // The game loop mutates refs and paints the canvas directly; React state
    // only carries what the chrome around the board shows (score, game over).
    const snakeRef = useRef<Point[]>(initialSnake());
    const foodRef = useRef<Point>(randomFood(snakeRef.current));
    const directionRef = useRef<Direction>('right');
    const queuedRef = useRef<Direction | null>(null);

    const draw = useCallback(() => {
        const ctx = canvasRef.current?.getContext('2d');
        if (!ctx) {
            return;
        }
        const styles = getComputedStyle(canvasRef.current!);
        ctx.fillStyle = styles.getPropertyValue('--center-channel-bg') || '#fff';
        ctx.fillRect(0, 0, CANVAS, CANVAS);

        ctx.fillStyle = styles.getPropertyValue('--error-text') || '#d24b4e';
        const food = foodRef.current;
        ctx.beginPath();
        ctx.arc((food.x + 0.5) * CELL, (food.y + 0.5) * CELL, CELL / 2.5, 0, 2 * Math.PI);
        ctx.fill();

        drawHotdog(ctx, snakeRef.current);
    }, []);

    useEffect(() => {
        snakeRef.current = initialSnake();
        foodRef.current = randomFood(snakeRef.current);
        directionRef.current = 'right';
        queuedRef.current = null;
        setScore(0);
        setGameOver(false);
        draw();

        const timer = setInterval(() => {
            if (queuedRef.current) {
                directionRef.current = queuedRef.current;
                queuedRef.current = null;
            }

            const snake = snakeRef.current;
            const head = snake[0];
            const direction = directionRef.current;
            const next: Point = {
                x: head.x + (direction === 'right' ? 1 : 0) - (direction === 'left' ? 1 : 0),
                y: head.y + (direction === 'down' ? 1 : 0) - (direction === 'up' ? 1 : 0),
            };

            const hitWall = next.x < 0 || next.x >= GRID || next.y < 0 || next.y >= GRID;
            const hitSelf = snake.some((p) => p.x === next.x && p.y === next.y);
            if (hitWall || hitSelf) {
                clearInterval(timer);
                setGameOver(true);
                return;
            }

            const ate = next.x === foodRef.current.x && next.y === foodRef.current.y;
            snakeRef.current = [next, ...(ate ? snake : snake.slice(0, -1))];
            if (ate) {
                foodRef.current = randomFood(snakeRef.current);
                setScore((s) => s + 1);
            }
            draw();
        }, TICK_MS);

        return () => clearInterval(timer);
    }, [round, draw]);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onClose();
                return;
            }
            const direction = DIRECTION_KEYS[e.key];
            if (!direction) {
                return;
            }

            // The board is the whole UI while it's open: arrows must steer,
            // not scroll the channel behind it.
            e.preventDefault();
            if (direction !== OPPOSITE[directionRef.current]) {
                queuedRef.current = direction;
            }
        };

        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [onClose]);

    return (
        <div
            className='SnakeGame__backdrop'
            role='dialog'
            aria-modal='true'
            aria-label='Snake'
        >
            <div className='SnakeGame'>
                <div className='SnakeGame__header'>
                    <span className='SnakeGame__title'>{'🌭'}</span>
                    <span className='SnakeGame__score'>
                        <FormattedMessage
                            id='snake_game.score'
                            defaultMessage='Score: {score}'
                            values={{score}}
                        />
                    </span>
                    <button
                        className='SnakeGame__close'
                        aria-label='Close'
                        onClick={onClose}
                    >
                        <i className='icon icon-close'/>
                    </button>
                </div>
                <div className='SnakeGame__board'>
                    <canvas
                        ref={canvasRef}
                        width={CANVAS}
                        height={CANVAS}
                    />
                    {gameOver && (
                        <div className='SnakeGame__over'>
                            <FormattedMessage
                                id='snake_game.game_over'
                                defaultMessage='Game over'
                            />
                            <button
                                className='btn btn-primary'
                                onClick={() => setRound((r) => r + 1)}
                            >
                                <FormattedMessage
                                    id='snake_game.play_again'
                                    defaultMessage='Play again'
                                />
                            </button>
                        </div>
                    )}
                </div>
                <div className='SnakeGame__hint'>
                    <FormattedMessage
                        id='snake_game.hint'
                        defaultMessage='Arrow keys or WASD to steer. Esc to ketchup later.'
                    />
                </div>
            </div>
        </div>
    );
};

export default SnakeGame;
