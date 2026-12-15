const ROWS = 6;
const COLUMNS = 7;
const COLORS = Object.freeze(["red", "yellow"]);
const DIRECTIONS = Object.freeze([
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1]
]);

function createGame() {
    return {
        board: Array.from({ length: ROWS }, () => Array(COLUMNS).fill(null)),
        turn: "red",
        status: "playing",
        winner: null,
        winningCells: null,
        lastMove: null
    };
}

function getWinningCells(board, row, column, color) {
    for (const [rowDelta, columnDelta] of DIRECTIONS) {
        const cells = [{ row, column }];
        for (const direction of [1, -1]) {
            let nextRow = row + rowDelta * direction;
            let nextColumn = column + columnDelta * direction;
            while (
                nextRow >= 0 &&
                nextRow < ROWS &&
                nextColumn >= 0 &&
                nextColumn < COLUMNS &&
                board[nextRow][nextColumn] === color
            ) {
                cells.push({ row: nextRow, column: nextColumn });
                nextRow += rowDelta * direction;
                nextColumn += columnDelta * direction;
            }
        }
        if (cells.length >= 4) return cells;
    }
    return null;
}

function getPlayerState(game, playerColor) {
    return {
        board: game.board.map(row => [...row]),
        turn: game.turn,
        status: game.status,
        winner: game.winner,
        winningCells: game.winningCells?.map(cell => ({ ...cell })) || null,
        lastMove: game.lastMove ? { ...game.lastMove } : null,
        playerColor
    };
}

function playMove(game, playerColor, column) {
    if (!COLORS.includes(playerColor)) {
        throw new Error("Jogador inválido.");
    }
    if (game.status !== "playing") {
        throw new Error("A partida já terminou.");
    }
    if (game.turn !== playerColor) {
        throw new Error("Aguarde sua vez.");
    }
    if (!Number.isInteger(column) || column < 0 || column >= COLUMNS) {
        throw new Error("Coluna inválida.");
    }

    let row = ROWS - 1;
    while (row >= 0 && game.board[row][column] !== null) {
        row -= 1;
    }
    if (row < 0) {
        throw new Error("Essa coluna está cheia.");
    }

    game.board[row][column] = playerColor;
    game.lastMove = { row, column };
    const winningCells = getWinningCells(game.board, row, column, playerColor);
    if (winningCells) {
        game.status = "finished";
        game.winner = playerColor;
        game.winningCells = winningCells;
        return game;
    }

    if (game.board.every(boardRow => boardRow.every(Boolean))) {
        game.status = "finished";
        game.winner = null;
        return game;
    }

    game.turn = playerColor === "red" ? "yellow" : "red";
    return game;
}

module.exports = {
    createGame,
    getPlayerState,
    playMove
};
