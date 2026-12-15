const test = require("node:test");
const assert = require("node:assert/strict");
const connectFourService = require("../src/sockets/services/connectFourService");

test("creates a six-by-seven board and starts with red", () => {
    const game = connectFourService.createGame();
    const state = connectFourService.getPlayerState(game, "red");

    assert.equal(state.board.length, 6);
    assert.ok(state.board.every(row => row.length === 7 && row.every(cell => cell === null)));
    assert.equal(state.turn, "red");
    assert.equal(state.status, "playing");
});

test("drops pieces to the lowest empty row and alternates turns", () => {
    const game = connectFourService.createGame();

    connectFourService.playMove(game, "red", 3);
    connectFourService.playMove(game, "yellow", 3);

    assert.equal(game.board[5][3], "red");
    assert.equal(game.board[4][3], "yellow");
    assert.equal(game.turn, "red");
    assert.deepEqual(game.lastMove, { row: 4, column: 3 });
});

test("detects horizontal, vertical, and diagonal wins", () => {
    const horizontal = connectFourService.createGame();
    for (const [color, column] of [
        ["red", 0], ["yellow", 0],
        ["red", 1], ["yellow", 1],
        ["red", 2], ["yellow", 2],
        ["red", 3]
    ]) {
        connectFourService.playMove(horizontal, color, column);
    }
    assert.equal(horizontal.winner, "red");
    assert.equal(horizontal.winningCells.length, 4);

    const vertical = connectFourService.createGame();
    for (const [color, column] of [
        ["red", 0], ["yellow", 1],
        ["red", 0], ["yellow", 1],
        ["red", 0], ["yellow", 1],
        ["red", 0]
    ]) {
        connectFourService.playMove(vertical, color, column);
    }
    assert.equal(vertical.winner, "red");
    assert.equal(vertical.winningCells.length, 4);

    const diagonal = connectFourService.createGame();
    for (const [color, column] of [
        ["red", 0], ["yellow", 1],
        ["red", 1], ["yellow", 2],
        ["red", 4], ["yellow", 2],
        ["red", 2], ["yellow", 3],
        ["red", 4], ["yellow", 3],
        ["red", 4], ["yellow", 3],
        ["red", 3]
    ]) {
        connectFourService.playMove(diagonal, color, column);
    }
    assert.equal(diagonal.winner, "red");
    assert.equal(diagonal.winningCells.length, 4);
});

test("ends in a draw when the board fills without a winning line", () => {
    const game = connectFourService.createGame();
    const rows = [
        "RRYYYRR",
        "RYRYRRR",
        "RYRRRYR",
        "YRYYYRY",
        "YYYRYYY",
        "RYYRYRR"
    ];
    game.board = rows.map((row, rowIndex) =>
        [...row].map((cell, column) =>
            rowIndex === 0 && column === 0
                ? null
                : cell === "R"
                    ? "red"
                    : "yellow"
        )
    );

    connectFourService.playMove(game, "red", 0);

    assert.equal(game.status, "finished");
    assert.equal(game.winner, null);
    assert.throws(
        () => connectFourService.playMove(game, "red", 1),
        /partida já terminou/
    );
});

test("rejects invalid turns and full columns", () => {
    const game = connectFourService.createGame();

    assert.throws(() => connectFourService.playMove(game, "yellow", 0), /Aguarde sua vez/);
    assert.throws(() => connectFourService.playMove(game, "red", 7), /Coluna inválida/);
    for (let index = 0; index < 6; index += 1) {
        connectFourService.playMove(game, game.turn, 0);
    }
    assert.throws(() => connectFourService.playMove(game, game.turn, 0), /coluna está cheia/);
});
