const test = require("node:test");
const assert = require("node:assert/strict");
const checkersService = require("../src/sockets/services/checkersService");

function emptyBoard() {
    return Array.from({ length: 8 }, () => Array(8).fill(null));
}

function customGame(board) {
    const game = checkersService.createGame();
    game.board = board;
    return game;
}

test("creates a Brazilian checkers board with twelve pieces per side", () => {
    const game = checkersService.createGame();
    const pieces = game.board.flat().filter(Boolean);

    assert.equal(pieces.filter(piece => piece.color === "white").length, 12);
    assert.equal(pieces.filter(piece => piece.color === "black").length, 12);
    assert.equal(game.turn, "white");
});

test("requires a capture and completes consecutive captures before changing turns", () => {
    const board = emptyBoard();
    board[5][0] = { color: "white", king: false };
    board[5][6] = { color: "white", king: false };
    board[4][1] = { color: "black", king: false };
    board[2][3] = { color: "black", king: false };
    const game = customGame(board);

    assert.deepEqual(
        checkersService.getPlayerState(game, "white").legalMoves.map(move => move.to),
        [{ row: 3, col: 2 }]
    );
    checkersService.playMove(game, "white", { row: 5, col: 0 }, { row: 3, col: 2 });
    assert.deepEqual(game.mustContinue, { row: 3, col: 2 });
    assert.equal(game.turn, "white");

    assert.throws(
        () => checkersService.playMove(game, "white", { row: 5, col: 6 }, { row: 4, col: 5 }),
        /não é permitida/
    );
    checkersService.playMove(game, "white", { row: 3, col: 2 }, { row: 1, col: 4 });
    assert.equal(game.status, "finished");
    assert.equal(game.winner, "white");
    assert.equal(game.board[4][1], null);
    assert.equal(game.board[2][3], null);
});

test("enforces the route that captures the largest number of pieces", () => {
    const board = emptyBoard();
    board[5][0] = { color: "white", king: false };
    board[5][4] = { color: "white", king: false };
    board[4][1] = { color: "black", king: false };
    board[4][5] = { color: "black", king: false };
    board[2][5] = { color: "black", king: false };
    const game = customGame(board);

    assert.deepEqual(
        checkersService.getPlayerState(game, "white").legalMoves.map(move => move.from),
        [{ row: 5, col: 4 }]
    );
});

test("allows a flying king to choose an empty landing square beyond a capture", () => {
    const board = emptyBoard();
    board[5][0] = { color: "white", king: true };
    board[3][2] = { color: "black", king: false };
    const game = customGame(board);

    const moves = checkersService.getPlayerState(game, "white").legalMoves;
    assert.deepEqual(
        moves.map(move => move.to),
        [
            { row: 2, col: 3 },
            { row: 1, col: 4 },
            { row: 0, col: 5 }
        ]
    );
});
