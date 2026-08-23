const express = require("express");
const session = require("express-session");
const sqlite3 = require("sqlite3").verbose();
const bcrypt = require("bcryptjs");
const path = require("path");
const crypto = require("crypto");

const app = express();

const PORT = process.env.PORT || 3000;

const DB_FILE = path.join(
    __dirname,
    "database.sqlite"
);


/* =========================================
   EXPRESS
========================================= */

app.use(express.json({
    limit: "50kb"
}));

app.use(express.urlencoded({
    extended: false
}));

app.use(
    session({
        secret:
            process.env.SESSION_SECRET ||
            "change-this-demo-secret",

        resave: false,

        saveUninitialized: false,

        cookie: {
            httpOnly: true,
            sameSite: "lax",
            secure: false,
            maxAge:
                1000 * 60 * 60 * 24 * 7
        }
    })
);


/* =========================================
   STATIC FILES
========================================= */

app.use(
    express.static(
        path.join(__dirname, "public")
    )
);


/* =========================================
   SQLITE
========================================= */

const db =
    new sqlite3.Database(
        DB_FILE,
        err => {

            if (err) {
                console.error(
                    "Database error:",
                    err
                );

                process.exit(1);
            }

            console.log(
                "SQLite database connected."
            );

            initializeDatabase();
        }
    );


function run(sql, params = []) {

    return new Promise(
        (resolve, reject) => {

            db.run(
                sql,
                params,
                function (err) {

                    if (err) {
                        reject(err);
                        return;
                    }

                    resolve({
                        id: this.lastID,
                        changes:
                            this.changes
                    });
                }
            );
        }
    );
}


function get(sql, params = []) {

    return new Promise(
        (resolve, reject) => {

            db.get(
                sql,
                params,
                (err, row) => {

                    if (err) {
                        reject(err);
                        return;
                    }

                    resolve(row);
                }
            );
        }
    );
}


function all(sql, params = []) {

    return new Promise(
        (resolve, reject) => {

            db.all(
                sql,
                params,
                (err, rows) => {

                    if (err) {
                        reject(err);
                        return;
                    }

                    resolve(rows);
                }
            );
        }
    );
}


/* =========================================
   DATABASE
========================================= */

async function initializeDatabase() {

    try {

        await run(`
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                balance INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            )
        `);


        await run(`
            CREATE TABLE IF NOT EXISTS upgrades (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                option TEXT NOT NULL,
                amount INTEGER NOT NULL,
                result TEXT NOT NULL,
                reward INTEGER NOT NULL DEFAULT 0,
                position REAL NOT NULL,
                created_at TEXT NOT NULL,

                FOREIGN KEY(user_id)
                REFERENCES users(id)
            )
        `);


        await run(`
            CREATE TABLE IF NOT EXISTS requests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                type TEXT NOT NULL,
                game_username TEXT NOT NULL,
                amount INTEGER NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                created_at TEXT NOT NULL,

                FOREIGN KEY(user_id)
                REFERENCES users(id)
            )
        `);


        console.log(
            "Database initialized."
        );

    } catch (error) {

        console.error(
            "Database initialization failed:",
            error
        );

        process.exit(1);
    }
}


/* =========================================
   HELPERS
========================================= */

function now() {

    return new Date()
        .toISOString()
        .replace("T", " ")
        .slice(0, 19);
}


function normalizeUsername(username) {

    return String(
        username || ""
    )
        .trim()
        .slice(0, 20);
}


function validUsername(username) {

    return /^[A-Za-zА-Яа-я0-9_]{3,20}$/
        .test(username);
}


function validPassword(password) {

    return (
        typeof password === "string" &&
        password.length >= 4 &&
        password.length <= 100
    );
}


function integerAmount(value) {

    const number =
        Number(value);

    if (
        !Number.isFinite(number) ||
        !Number.isInteger(number)
    ) {
        return null;
    }

    return number;
}


/* =========================================
   AUTH MIDDLEWARE
========================================= */

function requireLogin(
    req,
    res,
    next
) {

    if (!req.session.userId) {

        return res
            .status(401)
            .json({
                error:
                    "Необходимо войти в аккаунт"
            });
    }

    next();
}


/* =========================================
   OPTIONS
========================================= */

/*
    ВАЖНО:

    Это серверная конфигурация.

    x2  -> выигрыш x2
    x4  -> выигрыш x4
    x8  -> выигрыш x8

    75% -> x1.5
    55% -> x2.5
    35% -> x5

    Зона выигрыша соответствует
    указанному проценту.
*/

const OPTIONS = {

    x2: {
        chance: 50,
        multiplier: 2
    },

    x4: {
        chance: 25,
        multiplier: 4
    },

    x8: {
        chance: 12.5,
        multiplier: 8
    },

    p75: {
        chance: 75,
        multiplier: 1.5
    },

    p55: {
        chance: 55,
        multiplier: 2.5
    },

    p35: {
        chance: 35,
        multiplier: 5
    }
};


/* =========================================
   RANDOM POSITION
========================================= */

function randomPosition() {

    return crypto.randomInt(
        0,
        1000000
    ) / 10000;
}


/* =========================================
   REGISTER
========================================= */

app.post(
    "/api/register",
    async (req, res) => {

        try {

            const username =
                normalizeUsername(
                    req.body.username
                );

            const password =
                req.body.password;


            if (
                !validUsername(
                    username
                )
            ) {

                return res
                    .status(400)
                    .json({
                        error:
                            "Ник должен содержать 3–20 символов: буквы, цифры или _"
                    });
            }


            if (
                !validPassword(
                    password
                )
            ) {

                return res
                    .status(400)
                    .json({
                        error:
                            "Пароль должен быть от 4 символов"
                    });
            }


            const existing =
                await get(
                    `
                    SELECT id
                    FROM users
                    WHERE username = ?
                    `,
                    [username]
                );


            if (existing) {

                return res
                    .status(409)
                    .json({
                        error:
                            "Такой ник уже существует"
                    });
            }


            const hash =
                await bcrypt.hash(
                    password,
                    10
                );


            const result =
                await run(
                    `
                    INSERT INTO users
                    (
                        username,
                        password_hash,
                        balance,
                        created_at
                    )
                    VALUES (?, ?, ?, ?)
                    `,
                    [
                        username,
                        hash,
                        0,
                        now()
                    ]
                );


            req.session.userId =
                result.id;


            res.json({
                ok: true
            });

        } catch (error) {

            console.error(
                error
            );

            res
                .status(500)
                .json({
                    error:
                        "Не удалось создать аккаунт"
                });
        }
    }
);


/* =========================================
   LOGIN
========================================= */

app.post(
    "/api/login",
    async (req, res) => {

        try {

            const username =
                normalizeUsername(
                    req.body.username
                );

            const password =
                req.body.password;


            const user =
                await get(
                    `
                    SELECT *
                    FROM users
                    WHERE username = ?
                    `,
                    [username]
                );


            if (!user) {

                return res
                    .status(401)
                    .json({
                        error:
                            "Неверный ник или пароль"
                    });
            }


            const valid =
                await bcrypt.compare(
                    password,
                    user.password_hash
                );


            if (!valid) {

                return res
                    .status(401)
                    .json({
                        error:
                            "Неверный ник или пароль"
                    });
            }


            req.session.userId =
                user.id;


            res.json({
                ok: true
            });

        } catch (error) {

            console.error(
                error
            );

            res
                .status(500)
                .json({
                    error:
                        "Ошибка входа"
                });
        }
    }
);


/* =========================================
   LOGOUT
========================================= */

app.post(
    "/api/logout",
    (req, res) => {

        req.session.destroy(
            () => {

                res.json({
                    ok: true
                });
            }
        );
    }
);


/* =========================================
   PROFILE
========================================= */

app.get(
    "/api/profile",
    requireLogin,
    async (req, res) => {

        try {

            const user =
                await get(
                    `
                    SELECT
                        id,
                        username,
                        balance,
                        created_at
                    FROM users
                    WHERE id = ?
                    `,
                    [
                        req.session.userId
                    ]
                );


            if (!user) {

                return res
                    .status(401)
                    .json({
                        error:
                            "Пользователь не найден"
                    });
            }


            res.json({
                id: user.id,
                username:
                    user.username,
                balance:
                    user.balance,
                created_at:
                    user.created_at
            });

        } catch (error) {

            console.error(
                error
            );

            res
                .status(500)
                .json({
                    error:
                        "Ошибка профиля"
                });
        }
    }
);


/* =========================================
   UPGRADE
========================================= */

app.post(
    "/api/upgrade",
    requireLogin,
    async (req, res) => {

        try {

            const option =
                String(
                    req.body.option || ""
                );

            const amount =
                integerAmount(
                    req.body.amount
                );


            if (
                !OPTIONS[option]
            ) {

                return res
                    .status(400)
                    .json({
                        error:
                            "Неверный множитель"
                    });
            }


            if (
                amount === null ||
                amount <= 0
            ) {

                return res
                    .status(400)
                    .json({
                        error:
                            "Неверная сумма"
                    });
            }


            /*
              Для демо ограничиваем одну ставку.
            */

            if (
                amount > 100000
            ) {

                return res
                    .status(400)
                    .json({
                        error:
                            "Максимальная сумма — 100 000"
                    });
            }


            const user =
                await get(
                    `
                    SELECT *
                    FROM users
                    WHERE id = ?
                    `,
                    [
                        req.session.userId
                    ]
                );


            if (!user) {

                return res
                    .status(401)
                    .json({
                        error:
                            "Пользователь не найден"
                    });
            }


            if (
                user.balance < amount
            ) {

                return res
                    .status(400)
                    .json({
                        error:
                            "Недостаточно средств"
                    });
            }


            const config =
                OPTIONS[option];


            /*
              Сервер самостоятельно
              определяет положение стрелки.
            */

            const position =
                randomPosition();


            /*
              Позиция 0–chance означает
              выигрышную область.
            */

            const win =
                position <
                config.chance;


            let reward = 0;


            if (win) {

                reward =
                    Math.floor(
                        amount *
                        config.multiplier
                    );
            }


            const newBalance =
                win
                    ? user.balance -
                      amount +
                      reward
                    : user.balance -
                      amount;


            /*
              Транзакция SQLite.
            */

            await run(
                "BEGIN TRANSACTION"
            );


            try {

                await run(
                    `
                    UPDATE users
                    SET balance = ?
                    WHERE id = ?
                    `,
                    [
                        newBalance,
                        user.id
                    ]
                );


                await run(
                    `
                    INSERT INTO upgrades
                    (
                        user_id,
                        option,
                        amount,
                        result,
                        reward,
                        position,
                        created_at
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    `,
                    [
                        user.id,
                        option,
                        amount,
                        win
                            ? "win"
                            : "lose",
                        reward,
                        position,
                        now()
                    ]
                );


                await run(
                    "COMMIT"
                );

            } catch (error) {

                await run(
                    "ROLLBACK"
                );

                throw error;
            }


            res.json({

                ok: true,

                win,

                reward,

                balance:
                    newBalance,

                position,

                option,

                chance:
                    config.chance,

                multiplier:
                    config.multiplier
            });

        } catch (error) {

            console.error(
                "Upgrade error:",
                error
            );

            res
                .status(500)
                .json({
                    error:
                        "Ошибка апгрейда"
                });
        }
    }
);


/* =========================================
   DEPOSIT REQUEST
========================================= */

app.post(
    "/api/deposit",
    requireLogin,
    async (req, res) => {

        try {

            const gameUsername =
                String(
                    req.body.gameUsername ||
                    ""
                )
                    .trim()
                    .slice(0, 30);

            const amount =
                integerAmount(
                    req.body.amount
                );


            if (
                gameUsername.length < 3
            ) {

                return res
                    .status(400)
                    .json({
                        error:
                            "Введите игровой ник"
                    });
            }


            if (
                amount === null ||
                amount <= 0
            ) {

                return res
                    .status(400)
                    .json({
                        error:
                            "Введите корректную сумму"
                    });
            }


            if (
                amount > 100000
            ) {

                return res
                    .status(400)
                    .json({
                        error:
                            "Максимум — 100 000"
                    });
            }


            await run(
                `
                INSERT INTO requests
                (
                    user_id,
                    type,
                    game_username,
                    amount,
                    status,
                    created_at
                )
                VALUES (?, ?, ?, ?, ?, ?)
                `,
                [
                    req.session.userId,
                    "deposit",
                    gameUsername,
                    amount,
                    "pending",
                    now()
                ]
            );


            res.json({
                ok: true
            });

        } catch (error) {

            console.error(
                error
            );

            res
                .status(500)
                .json({
                    error:
                        "Не удалось создать заявку"
                });
        }
    }
);


/* =========================================
   WITHDRAW REQUEST
========================================= */

app.post(
    "/api/withdraw",
    requireLogin,
    async (req, res) => {

        try {

            const gameUsername =
                String(
                    req.body.gameUsername ||
                    ""
                )
                    .trim()
                    .slice(0, 30);

            const amount =
                integerAmount(
                    req.body.amount
                );


            if (
                gameUsername.length < 3
            ) {

                return res
                    .status(400)
                    .json({
                        error:
                            "Введите игровой ник"
                    });
            }


            if (
                amount === null ||
                amount <= 0
            ) {

                return res
                    .status(400)
                    .json({
                        error:
                            "Введите корректную сумму"
                    });
            }


            if (
                amount > 100000
            ) {

                return res
                    .status(400)
                    .json({
                        error:
                            "Максимум вывода — 100 000"
                    });
            }


            const user =
                await get(
                    `
                    SELECT *
                    FROM users
                    WHERE id = ?
                    `,
                    [
                        req.session.userId
                    ]
                );


            if (!user) {

                return res
                    .status(401)
                    .json({
                        error:
                            "Пользователь не найден"
                    });
            }


            if (
                user.balance < amount
            ) {

                return res
                    .status(400)
                    .json({
                        error:
                            "Недостаточно средств"
                    });
            }


            /*
              Средства резервируются сразу.
            */

            await run(
                `
                UPDATE users
                SET balance = balance - ?
                WHERE id = ?
                `,
                [
                    amount,
                    user.id
                ]
            );


            await run(
                `
                INSERT INTO requests
                (
                    user_id,
                    type,
                    game_username,
                    amount,
                    status,
                    created_at
                )
                VALUES (?, ?, ?, ?, ?, ?)
                `,
                [
                    user.id,
                    "withdraw",
                    gameUsername,
                    amount,
                    "pending",
                    now()
                ]
            );


            res.json({
                ok: true
            });

        } catch (error) {

            console.error(
                error
            );

            res
                .status(500)
                .json({
                    error:
                        "Не удалось создать заявку"
                });
        }
    }
);


/* =========================================
   HISTORY
========================================= */

app.get(
    "/api/history",
    requireLogin,
    async (req, res) => {

        try {

            const upgrades =
                await all(
                    `
                    SELECT
                        option,
                        amount,
                        result,
                        reward,
                        position,
                        created_at
                    FROM upgrades
                    WHERE user_id = ?
                    ORDER BY id DESC
                    LIMIT 100
                    `,
                    [
                        req.session.userId
                    ]
                );


            const requests =
                await all(
                    `
                    SELECT
                        type,
                        game_username,
                        amount,
                        status,
                        created_at
                    FROM requests
                    WHERE user_id = ?
                    ORDER BY id DESC
                    LIMIT 100
                    `,
                    [
                        req.session.userId
                    ]
                );


            res.json({
                upgrades,
                requests
            });

        } catch (error) {

            console.error(
                error
            );

            res
                .status(500)
                .json({
                    error:
                        "Ошибка истории"
                });
        }
    }
);


/* =========================================
   ADMIN
========================================= */

/*
   Это простая демо-админка API.

   Для запуска задай:

   ADMIN_KEY=твой_секрет

   Не используй простой ключ в настоящем
   финансовом сервисе.
*/

function requireAdmin(
    req,
    res,
    next
) {

    const key =
        req.headers[
            "x-admin-key"
        ];

    const adminKey =
        process.env.ADMIN_KEY;


    if (
        !adminKey ||
        !key ||
        key !== adminKey
    ) {

        return res
            .status(403)
            .json({
                error:
                    "Нет доступа"
            });
    }


    next();
}


/* =========================================
   ADMIN REQUESTS
========================================= */

app.get(
    "/api/admin/requests",
    requireAdmin,
    async (req, res) => {

        try {

            const requests =
                await all(
                    `
                    SELECT
                        requests.*,
                        users.username
                    FROM requests
                    JOIN users
                        ON users.id =
                           requests.user_id
                    ORDER BY requests.id DESC
                    LIMIT 200
                    `
                );


            res.json({
                requests
            });

        } catch (error) {

            console.error(
                error
            );

            res
                .status(500)
                .json({
                    error:
                        "Ошибка админки"
                });
        }
    }
);


/* =========================================
   ADMIN APPROVE DEPOSIT
========================================= */

app.post(
    "/api/admin/deposit/:id/approve",
    requireAdmin,
    async (req, res) => {

        try {

            const request =
                await get(
                    `
                    SELECT *
                    FROM requests
                    WHERE id = ?
                      AND type = 'deposit'
                    `,
                    [
                        req.params.id
                    ]
                );


            if (!request) {

                return res
                    .status(404)
                    .json({
                        error:
                            "Заявка не найдена"
                    });
            }


            if (
                request.status !==
                "pending"
            ) {

                return res
                    .status(400)
                    .json({
                        error:
                            "Заявка уже обработана"
                    });
            }


            await run(
                "BEGIN TRANSACTION"
            );


            try {

                await run(
                    `
                    UPDATE users
                    SET balance =
                        balance + ?
                    WHERE id = ?
                    `,
                    [
                        request.amount,
                        request.user_id
                    ]
                );


                await run(
                    `
                    UPDATE requests
                    SET status = 'approved'
                    WHERE id = ?
                    `,
                    [
                        request.id
                    ]
                );


                await run(
                    "COMMIT"
                );

            } catch (error) {

                await run(
                    "ROLLBACK"
                );

                throw error;
            }


            res.json({
                ok: true
            });

        } catch (error) {

            console.error(
                error
            );

            res
                .status(500)
                .json({
                    error:
                        "Ошибка подтверждения"
                });
        }
    }
);


/* =========================================
   ADMIN REJECT DEPOSIT
========================================= */

app.post(
    "/api/admin/deposit/:id/reject",
    requireAdmin,
    async (req, res) => {

        try {

            const result =
                await run(
                    `
                    UPDATE requests
                    SET status = 'rejected'
                    WHERE id = ?
                      AND type = 'deposit'
                      AND status = 'pending'
                    `,
                    [
                        req.params.id
                    ]
                );


            if (
                result.changes === 0
            ) {

                return res
                    .status(404)
                    .json({
                        error:
                            "Заявка не найдена"
                    });
            }


            res.json({
                ok: true
            });

        } catch (error) {

            console.error(
                error
            );

            res
                .status(500)
                .json({
                    error:
                        "Ошибка"
                });
        }
    }
);


/* =========================================
   ADMIN APPROVE WITHDRAW
========================================= */

app.post(
    "/api/admin/withdraw/:id/approve",
    requireAdmin,
    async (req, res) => {

        try {

            const result =
                await run(
                    `
                    UPDATE requests
                    SET status = 'approved'
                    WHERE id = ?
                      AND type = 'withdraw'
                      AND status = 'pending'
                    `,
                    [
                        req.params.id
                    ]
                );


            if (
                result.changes === 0
            ) {

                return res
                    .status(404)
                    .json({
                        error:
                            "Заявка не найдена"
                    });
            }


            res.json({
                ok: true
            });

        } catch (error) {

            console.error(
                error
            );

            res
                .status(500)
                .json({
                    error:
                        "Ошибка"
                });
        }
    }
);


/* =========================================
   ADMIN REJECT WITHDRAW
========================================= */

app.post(
    "/api/admin/withdraw/:id/reject",
    requireAdmin,
    async (req, res) => {

        try {

            const request =
                await get(
                    `
                    SELECT *
                    FROM requests
                    WHERE id = ?
                      AND type = 'withdraw'
                    `,
                    [
                        req.params.id
                    ]
                );


            if (!request) {

                return res
                    .status(404)
                    .json({
                        error:
                            "Заявка не найдена"
                    });
            }


            if (
                request.status !==
                "pending"
            ) {

                return res
                    .status(400)
                    .json({
                        error:
                            "Заявка уже обработана"
                    });
            }


            await run(
                "BEGIN TRANSACTION"
            );


            try {

                /*
                  Возвращаем зарезервированные
                  виртуальные кредиты.
                */

                await run(
                    `
                    UPDATE users
                    SET balance =
                        balance + ?
                    WHERE id = ?
                    `,
                    [
                        request.amount,
                        request.user_id
                    ]
                );


                await run(
                    `
                    UPDATE requests
                    SET status = 'rejected'
                    WHERE id = ?
                    `,
                    [
                        request.id
                    ]
                );


                await run(
                    "COMMIT"
                );

            } catch (error) {

                await run(
                    "ROLLBACK"
                );

                throw error;
            }


            res.json({
                ok: true
            });

        } catch (error) {

            console.error(
                error
            );

            res
                .status(500)
                .json({
                    error:
                        "Ошибка отклонения"
                });
        }
    }
);


/* =========================================
   SPA FALLBACK
========================================= */

app.get(
    "*",
    (req, res) => {

        res.sendFile(
            path.join(
                __dirname,
                "public",
                "index.html"
            )
        );
    }
);


/* =========================================
   START SERVER
========================================= */

app.listen(
    PORT,
    "0.0.0.0",
    () => {

        console.log("");
        console.log(
            "================================"
        );

        console.log(
            " San Diego Upgrader"
        );

        console.log(
            " Server: http://localhost:" +
            PORT
        );

        console.log(
            "================================"
        );

        console.log("");
    }
);


/* =========================================
   GRACEFUL SHUTDOWN
========================================= */

process.on(
    "SIGINT",
    () => {

        db.close(
            () => {

                console.log(
                    "Database closed."
                );

                process.exit(0);
            }
        );
    }
);