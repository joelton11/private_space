const SIZE = 8;
const COLORS = Object.freeze(["white", "black"]);
const DIRECTIONS = Object.freeze([
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1]
]);

function emptyBoard() {
    return Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
}

function cloneBoard(board) {
    return board.map(row => row.map(piece => piece ? { ...piece } : null));
}

function inBounds(row, col) {
    return row >= 0 && row < SIZE && col >= 0 && col < SIZE;
}

function oppositeColor(color) {
    return color === "white" ? "black" : "white";
}

function samePosition(first, second) {
    return first.row === second.row && first.col === second.col;
}

function validPosition(position) {
    return position &&
        Number.isInteger(position.row) &&
        Number.isInteger(position.col) &&
        inBounds(position.row, position.col);
}

function createGame() {
    const board = emptyBoard();

    for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < SIZE; col += 1) {
            if ((row + col) % 2 === 1) {
                board[row][col] = { color: "black", king: false };
            }
        }
    }

    for (let row = 5; row < SIZE; row += 1) {
        for (let col = 0; col < SIZE; col += 1) {
            if ((row + col) % 2 === 1) {
                board[row][col] = { color: "white", king: false };
            }
        }
    }

    return {
        board,
        turn: "white",
        status: "playing",
        winner: null,
        mustContinue: null,
        pendingSequences: null,
        lastMove: null
    };
}

function getCaptureSteps(board, row, col, piece) {
    const steps = [];
    const enemyColor = oppositeColor(piece.color);

    if (!piece.king) {
        for (const [rowDelta, colDelta] of DIRECTIONS) {
            const capturedRow = row + rowDelta;
            const capturedCol = col + colDelta;
            const toRow = row + rowDelta * 2;
            const toCol = col + colDelta * 2;
            if (
                inBounds(toRow, toCol) &&
                board[capturedRow][capturedCol]?.color === enemyColor &&
                !board[toRow][toCol]
            ) {
                steps.push({
                    from: { row, col },
                    to: { row: toRow, col: toCol },
                    captured: { row: capturedRow, col: capturedCol }
                });
            }
        }
        return steps;
    }

    for (const [rowDelta, colDelta] of DIRECTIONS) {
        let scanRow = row + rowDelta;
        let scanCol = col + colDelta;

        while (inBounds(scanRow, scanCol) && !board[scanRow][scanCol]) {
            scanRow += rowDelta;
            scanCol += colDelta;
        }

        if (
            !inBounds(scanRow, scanCol) ||
            board[scanRow][scanCol].color !== enemyColor
        ) {
            continue;
        }

        const captured = { row: scanRow, col: scanCol };
        scanRow += rowDelta;
        scanCol += colDelta;
        while (inBounds(scanRow, scanCol) && !board[scanRow][scanCol]) {
            steps.push({
                from: { row, col },
                to: { row: scanRow, col: scanCol },
                captured
            });
            scanRow += rowDelta;
            scanCol += colDelta;
        }
    }

    return steps;
}

function movePiece(board, step) {
    const piece = board[step.from.row][step.from.col];
    board[step.from.row][step.from.col] = null;
    if (step.captured) {
        board[step.captured.row][step.captured.col] = null;
    }

    const movedPiece = { ...piece };
    const promotes = !movedPiece.king && (
        (movedPiece.color === "white" && step.to.row === 0) ||
        (movedPiece.color === "black" && step.to.row === SIZE - 1)
    );
    if (promotes) {
        movedPiece.king = true;
    }
    board[step.to.row][step.to.col] = movedPiece;
    return promotes;
}

function findCaptureSequences(board, row, col, piece, path = []) {
    const steps = getCaptureSteps(board, row, col, piece);
    if (steps.length === 0) {
        return path.length > 0 ? [path] : [];
    }

    const sequences = [];
    for (const step of steps) {
        const nextBoard = cloneBoard(board);
        const promotes = movePiece(nextBoard, step);
        const nextPath = [...path, step];

        if (promotes) {
            sequences.push(nextPath);
            continue;
        }

        const continuations = findCaptureSequences(
            nextBoard,
            step.to.row,
            step.to.col,
            nextBoard[step.to.row][step.to.col],
            nextPath
        );
        sequences.push(...continuations);
    }

    return sequences;
}

function getQuietSteps(board, row, col, piece) {
    const steps = [];
    if (!piece.king) {
        const direction = piece.color === "white" ? -1 : 1;
        for (const colDelta of [-1, 1]) {
            const toRow = row + direction;
            const toCol = col + colDelta;
            if (inBounds(toRow, toCol) && !board[toRow][toCol]) {
                steps.push({
                    from: { row, col },
                    to: { row: toRow, col: toCol },
                    captured: null
                });
            }
        }
        return steps;
    }

    for (const [rowDelta, colDelta] of DIRECTIONS) {
        let toRow = row + rowDelta;
        let toCol = col + colDelta;
        while (inBounds(toRow, toCol) && !board[toRow][toCol]) {
            steps.push({
                from: { row, col },
                to: { row: toRow, col: toCol },
                captured: null
            });
            toRow += rowDelta;
            toCol += colDelta;
        }
    }
    return steps;
}

function getLegalTurns(board, color) {
    const captures = [];
    for (let row = 0; row < SIZE; row += 1) {
        for (let col = 0; col < SIZE; col += 1) {
            const piece = board[row][col];
            if (piece?.color === color) {
                captures.push(...findCaptureSequences(board, row, col, piece));
            }
        }
    }

    if (captures.length > 0) {
        const maximumCaptures = Math.max(...captures.map(sequence => sequence.length));
        return captures.filter(sequence => sequence.length === maximumCaptures);
    }

    const moves = [];
    for (let row = 0; row < SIZE; row += 1) {
        for (let col = 0; col < SIZE; col += 1) {
            const piece = board[row][col];
            if (piece?.color === color) {
                moves.push(...getQuietSteps(board, row, col, piece).map(step => [step]));
            }
        }
    }
    return moves;
}

function getPlayerState(game, playerColor) {
    const legalTurns = game.status === "playing" && game.turn === playerColor
        ? game.pendingSequences || getLegalTurns(game.board, playerColor)
        : [];
    const legalMoves = legalTurns.map(sequence => sequence[0]).filter(Boolean);

    return {
        board: cloneBoard(game.board),
        turn: game.turn,
        status: game.status,
        winner: game.winner,
        mustContinue: game.mustContinue ? { ...game.mustContinue } : null,
        lastMove: game.lastMove,
        playerColor,
        legalMoves
    };
}

function playMove(game, playerColor, from, to) {
    if (!COLORS.includes(playerColor)) {
        throw new Error("Jogador inválido.");
    }
    if (game.status !== "playing") {
        throw new Error("A partida já terminou.");
    }
    if (game.turn !== playerColor) {
        throw new Error("Aguarde sua vez.");
    }
    if (!validPosition(from) || !validPosition(to)) {
        throw new Error("Jogada inválida.");
    }

    const turns = game.pendingSequences ||
        getLegalTurns(game.board, playerColor);
    const matchingTurns = turns.filter(sequence =>
        sequence[0] &&
        samePosition(sequence[0].from, from) &&
        samePosition(sequence[0].to, to)
    );
    if (matchingTurns.length === 0) {
        throw new Error("Essa jogada não é permitida.");
    }

    const step = matchingTurns[0][0];
    const promotes = movePiece(game.board, step);
    game.lastMove = {
        from: step.from,
        to: step.to,
        captured: step.captured,
        promotes
    };

    const continuations = matchingTurns
        .map(sequence => sequence.slice(1))
        .filter(sequence => sequence.length > 0);
    if (continuations.length > 0) {
        game.pendingSequences = continuations;
        game.mustContinue = { ...step.to };
        return game;
    }

    game.pendingSequences = null;
    game.mustContinue = null;
    const nextColor = oppositeColor(playerColor);
    const opponentHasPieces = game.board.some(row =>
        row.some(piece => piece?.color === nextColor)
    );
    if (!opponentHasPieces || getLegalTurns(game.board, nextColor).length === 0) {
        game.status = "finished";
        game.winner = playerColor;
        return game;
    }

    game.turn = nextColor;
    return game;
}

module.exports = {
    createGame,
    getPlayerState,
    playMove
};
