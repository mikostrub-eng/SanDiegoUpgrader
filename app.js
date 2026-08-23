/* =========================================
   SAN DIEGO UPGRADER
   FRONTEND LOGIC
========================================= */

let authMode = "login";

let selectedOption = "x2";

let isSpinning = false;

let currentRotation = 0;

let profileData = null;


/* =========================================
   API
========================================= */

async function api(url, options = {}) {

    const response = await fetch(url, {
        headers: {
            "Content-Type": "application/json"
        },
        credentials: "same-origin",
        ...options
    });

    let data;

    try {
        data = await response.json();
    } catch {
        data = {
            error: "Ошибка ответа сервера"
        };
    }

    if (!response.ok) {
        throw new Error(
            data.error || "Ошибка сервера"
        );
    }

    return data;
}


/* =========================================
   AUTH MODE
========================================= */

function switchAuthMode() {

    const title =
        document.getElementById(
            "authTitle"
        );

    const description =
        document.querySelector(
            ".auth-description"
        );

    const button =
        document.getElementById(
            "authButton"
        );

    const switchButton =
        document.getElementById(
            "authSwitch"
        );

    const error =
        document.getElementById(
            "authError"
        );

    error.textContent = "";

    if (authMode === "login") {

        authMode = "register";

        title.textContent =
            "Регистрация";

        description.textContent =
            "Создайте новый аккаунт";

        button.textContent =
            "Зарегистрироваться";

        switchButton.textContent =
            "Уже есть аккаунт? Войти";

    } else {

        authMode = "login";

        title.textContent =
            "Вход";

        description.textContent =
            "Войдите в свой аккаунт";

        button.textContent =
            "Войти";

        switchButton.textContent =
            "Нет аккаунта? Зарегистрироваться";
    }
}


/* =========================================
   AUTH SUBMIT
========================================= */

async function submitAuth() {

    const username =
        document
            .getElementById(
                "authUsername"
            )
            .value
            .trim();

    const password =
        document
            .getElementById(
                "authPassword"
            )
            .value;

    const error =
        document.getElementById(
            "authError"
        );

    error.textContent = "";

    if (!username || !password) {

        error.textContent =
            "Заполните все поля";

        return;
    }

    const url =
        authMode === "login"
            ? "/api/login"
            : "/api/register";

    try {

        await api(url, {
            method: "POST",

            body: JSON.stringify({
                username,
                password
            })
        });

        document
            .getElementById(
                "authScreen"
            )
            .style.display = "none";

        await loadProfile();

        await loadHistory();

    } catch (error) {

        document
            .getElementById(
                "authError"
            )
            .textContent =
            error.message;
    }
}


/* =========================================
   LOAD PROFILE
========================================= */

async function loadProfile() {

    try {

        const user =
            await api(
                "/api/profile"
            );

        profileData = user;

        updateBalance(
            user.balance
        );

        const profileUsername =
            document.getElementById(
                "profileUsername"
            );

        const profileBalance =
            document.getElementById(
                "profileBalance"
            );

        if (profileUsername) {
            profileUsername.textContent =
                user.username;
        }

        if (profileBalance) {
            profileBalance.textContent =
                formatNumber(
                    user.balance
                );
        }

    } catch {

        showAuth();
    }
}


/* =========================================
   UPDATE BALANCE
========================================= */

function updateBalance(balance) {

    const element =
        document.getElementById(
            "headerBalance"
        );

    if (element) {

        element.textContent =
            formatNumber(balance);
    }

    const profileBalance =
        document.getElementById(
            "profileBalance"
        );

    if (profileBalance) {

        profileBalance.textContent =
            formatNumber(balance);
    }
}


/* =========================================
   NUMBER FORMAT
========================================= */

function formatNumber(number) {

    return Number(number || 0)
        .toLocaleString("ru-RU");
}


/* =========================================
   AUTH CHECK
========================================= */

async function checkAuth() {

    try {

        await loadProfile();

        document
            .getElementById(
                "authScreen"
            )
            .style.display = "none";

        await loadHistory();

    } catch {

        showAuth();
    }
}


function showAuth() {

    document
        .getElementById(
            "authScreen"
        )
        .style.display = "flex";
}


/* =========================================
   PAGE NAVIGATION
========================================= */

function showPage(
    page,
    button
) {

    document
        .querySelectorAll(".page")
        .forEach(element => {

            element.classList.add(
                "hidden"
            );
        });


    const selectedPage =
        document.getElementById(
            "page-" + page
        );

    if (selectedPage) {

        selectedPage.classList.remove(
            "hidden"
        );
    }


    document
        .querySelectorAll(
            ".menu-button"
        )
        .forEach(element => {

            element.classList.remove(
                "active"
            );
        });


    if (button) {

        button.classList.add(
            "active"
        );
    }


    if (page === "history") {
        loadHistory();
    }
}


/* =========================================
   SELECT OPTION
========================================= */

function selectOption(button) {

    if (isSpinning) {
        return;
    }

    document
        .querySelectorAll(".option")
        .forEach(element => {

            element.classList.remove(
                "active"
            );
        });

    button.classList.add(
        "active"
    );

    selectedOption =
        button.dataset.option;

    drawWheel();
}


/* =========================================
   WHEEL CONFIG
========================================= */

const wheelOptions = {

    x2: {
        label: "×2",
        zone: 50
    },

    x4: {
        label: "×4",
        zone: 25
    },

    x8: {
        label: "×8",
        zone: 12.5
    },

    p75: {
        label: "75%",
        zone: 75
    },

    p55: {
        label: "55%",
        zone: 55
    },

    p35: {
        label: "35%",
        zone: 35
    }
};


/* =========================================
   DRAW WHEEL
========================================= */

function drawWheel() {

    const canvas =
        document.getElementById(
            "wheelCanvas"
        );

    if (!canvas) {
        return;
    }

    const size =
        canvas.clientWidth || 500;

    const ratio =
        window.devicePixelRatio || 1;

    canvas.width =
        size * ratio;

    canvas.height =
        size * ratio;

    const ctx =
        canvas.getContext("2d");

    ctx.scale(
        ratio,
        ratio
    );

    const center =
        size / 2;

    const radius =
        size / 2 - 4;


    ctx.clearRect(
        0,
        0,
        size,
        size
    );


    /*
      Выбранная зона начинается
      сверху, возле стрелки.

      Например:

      ×2  = 50%
      ×4  = 25%
      ×8  = 12.5%

      75% = 75%
      55% = 55%
      35% = 35%
    */

    const zone =
        wheelOptions[
            selectedOption
        ].zone;


    const winningAngle =
        Math.PI * 2 *
        (zone / 100);


    const losingAngle =
        Math.PI * 2 -
        winningAngle;


    /*
      WIN ZONE
    */

    ctx.beginPath();

    ctx.moveTo(
        center,
        center
    );

    ctx.arc(
        center,
        center,
        radius,
        -Math.PI / 2,
        -Math.PI / 2 +
            winningAngle
    );

    ctx.closePath();

    ctx.fillStyle =
        "#e9b923";

    ctx.fill();


    /*
      LOSE ZONE
    */

    ctx.beginPath();

    ctx.moveTo(
        center,
        center
    );

    ctx.arc(
        center,
        center,
        radius,
        -Math.PI / 2 +
            winningAngle,
        -Math.PI / 2 +
            winningAngle +
            losingAngle
    );

    ctx.closePath();

    ctx.fillStyle =
        "#272a2e";

    ctx.fill();


    /*
      OUTLINE
    */

    ctx.beginPath();

    ctx.arc(
        center,
        center,
        radius,
        0,
        Math.PI * 2
    );

    ctx.strokeStyle =
        "#44484e";

    ctx.lineWidth = 3;

    ctx.stroke();


    /*
      DIVISION
    */

    ctx.beginPath();

    ctx.moveTo(
        center,
        center
    );

    ctx.lineTo(
        center +
            radius *
            Math.cos(
                -Math.PI / 2 +
                winningAngle
            ),

        center +
            radius *
            Math.sin(
                -Math.PI / 2 +
                winningAngle
            )
    );

    ctx.strokeStyle =
        "#101113";

    ctx.lineWidth = 3;

    ctx.stroke();


    /*
      LABEL
    */

    ctx.save();

    ctx.translate(
        center,
        center
    );

    ctx.rotate(
        winningAngle / 2 -
        Math.PI / 2
    );

    ctx.textAlign =
        "center";

    ctx.textBaseline =
        "middle";

    ctx.fillStyle =
        "#171307";

    ctx.font =
        "bold 18px Arial";

    ctx.fillText(
        wheelOptions[
            selectedOption
        ].label,
        radius * .55,
        0
    );

    ctx.restore();


    /*
      DECORATIVE DOTS
    */

    const dots = 24;

    for (
        let i = 0;
        i < dots;
        i++
    ) {

        const angle =
            i *
            Math.PI * 2 /
            dots;

        const x =
            center +
            Math.cos(angle) *
            (radius - 9);

        const y =
            center +
            Math.sin(angle) *
            (radius - 9);

        ctx.beginPath();

        ctx.arc(
            x,
            y,
            2,
            0,
            Math.PI * 2
        );

        ctx.fillStyle =
            "#777b80";

        ctx.fill();
    }
}


/* =========================================
   MAX AMOUNT
========================================= */

function setMaxAmount() {

    const amount =
        document.getElementById(
            "upgradeAmount"
        );

    if (!profileData) {
        return;
    }

    amount.value =
        Math.max(
            0,
            Number(
                profileData.balance
            )
        );
}


/* =========================================
   SPIN
========================================= */

async function spinWheel() {

    if (isSpinning) {
        return;
    }

    const amountInput =
        document.getElementById(
            "upgradeAmount"
        );

    const resultElement =
        document.getElementById(
            "spinResult"
        );

    const spinButton =
        document.getElementById(
            "spinButton"
        );

    const amount =
        Math.floor(
            Number(
                amountInput.value
            )
        );


    if (
        !Number.isFinite(amount) ||
        amount <= 0
    ) {

        resultElement.textContent =
            "Введите сумму";

        resultElement.className =
            "spin-result error";

        return;
    }


    if (
        !profileData ||
        amount >
            Number(
                profileData.balance
            )
    ) {

        resultElement.textContent =
            "Недостаточно средств";

        resultElement.className =
            "spin-result error";

        return;
    }


    isSpinning = true;

    spinButton.disabled = true;

    resultElement.textContent =
        "Вращение...";

    resultElement.className =
        "spin-result";


    try {

        /*
          Сначала сервер определяет
          выигрыш или проигрыш.

          Клиент не может сам выбрать
          результат.
        */

        const result =
            await api(
                "/api/upgrade",
                {
                    method: "POST",

                    body:
                        JSON.stringify({
                            option:
                                selectedOption,

                            amount
                        })
                }
            );


        /*
          Получаем позицию стрелки
          от сервера.
        */

        const position =
            Number(
                result.position
            );


        /*
          Вычисляем угол.

          0% находится под стрелкой.
        */

        const targetAngle =
            360 *
            (position / 100);


        /*
          Несколько полных оборотов
          перед остановкой.
        */

        const extraSpins =
            6 * 360;


        currentRotation +=
            extraSpins;


        currentRotation +=
            360 -
            targetAngle;


        const canvas =
            document.getElementById(
                "wheelCanvas"
            );


        canvas.style.transform =
            `rotate(${currentRotation}deg)`;


        setTimeout(() => {

            if (result.win) {

                resultElement.textContent =
                    `ВЫИГРЫШ +${formatNumber(
                        result.reward
                    )}`;

                resultElement.className =
                    "spin-result win";

            } else {

                resultElement.textContent =
                    "ПРОИГРЫШ";

                resultElement.className =
                    "spin-result lose";
            }


            profileData.balance =
                result.balance;

            updateBalance(
                result.balance
            );


            amountInput.value = "";

            isSpinning = false;

            spinButton.disabled =
                false;

            loadHistory();

        }, 5300);


    } catch (error) {

        resultElement.textContent =
            error.message;

        resultElement.className =
            "spin-result error";

        isSpinning = false;

        spinButton.disabled =
            false;
    }
}


/* =========================================
   DEPOSIT
========================================= */

async function createDeposit() {

    const username =
        document
            .getElementById(
                "depositGameUsername"
            )
            .value
            .trim();

    const amount =
        Math.floor(
            Number(
                document
                    .getElementById(
                        "depositAmount"
                    )
                    .value
            )
        );

    const message =
        document.getElementById(
            "depositMessage"
        );


    message.textContent = "";


    try {

        await api(
            "/api/deposit",
            {
                method: "POST",

                body:
                    JSON.stringify({
                        gameUsername:
                            username,

                        amount
                    })
            }
        );


        message.style.color =
            "#45c58a";

        message.textContent =
            "Заявка отправлена. Ожидайте подтверждения.";

        document
            .getElementById(
                "depositAmount"
            )
            .value = "";


    } catch (error) {

        message.style.color =
            "#e25c62";

        message.textContent =
            error.message;
    }
}


/* =========================================
   WITHDRAW
========================================= */

async function createWithdraw() {

    const username =
        document
            .getElementById(
                "withdrawGameUsername"
            )
            .value
            .trim();

    const amount =
        Math.floor(
            Number(
                document
                    .getElementById(
                        "withdrawAmount"
                    )
                    .value
            )
        );

    const message =
        document.getElementById(
            "withdrawMessage"
        );


    message.textContent = "";


    try {

        await api(
            "/api/withdraw",
            {
                method: "POST",

                body:
                    JSON.stringify({
                        gameUsername:
                            username,

                        amount
                    })
            }
        );


        message.style.color =
            "#45c58a";

        message.textContent =
            "Заявка на вывод отправлена.";

        document
            .getElementById(
                "withdrawAmount"
            )
            .value = "";


    } catch (error) {

        message.style.color =
            "#e25c62";

        message.textContent =
            error.message;
    }
}


/* =========================================
   HISTORY
========================================= */

async function loadHistory() {

    try {

        const data =
            await api(
                "/api/history"
            );

        renderHistory(
            data
        );

    } catch (error) {

        console.error(error);
    }
}


function renderHistory(data) {

    const element =
        document.getElementById(
            "historyList"
        );

    if (!element) {
        return;
    }


    const upgrades =
        data.upgrades || [];

    const requests =
        data.requests || [];


    if (
        upgrades.length === 0 &&
        requests.length === 0
    ) {

        element.innerHTML = `
            <div class="history-empty">
                История пока пустая
            </div>
        `;

        return;
    }


    let html = "";


    upgrades.forEach(item => {

        const win =
            item.result === "win";


        html += `
            <div class="history-item">

                <div class="history-main">

                    <div class="history-name">
                        ${escapeHTML(
                            item.option
                        )}
                    </div>

                    <div class="
                        history-value
                        ${win ? "win" : "lose"}
                    ">
                        ${
                            win
                                ? "+" +
                                  formatNumber(
                                      item.reward
                                  )
                                : "-" +
                                  formatNumber(
                                      item.amount
                                  )
                        }
                    </div>

                </div>

                <div class="history-date">
                    ${escapeHTML(
                        item.created_at
                    )}
                </div>

            </div>
        `;
    });


    requests.forEach(item => {

        const isDeposit =
            item.type ===
            "deposit";


        html += `
            <div class="history-item">

                <div class="history-main">

                    <div class="history-name">
                        ${
                            isDeposit
                                ? "Deposit"
                                : "Withdraw"
                        }
                    </div>

                    <div class="history-value">
                        ${formatNumber(
                            item.amount
                        )}
                    </div>

                </div>

                <div class="history-date">
                    ${escapeHTML(
                        item.status
                    )}
                    ·
                    ${escapeHTML(
                        item.created_at
                    )}
                </div>

            </div>
        `;
    });


    element.innerHTML =
        html;
}


/* =========================================
   PROFILE
========================================= */

async function openProfile() {

    const overlay =
        document.getElementById(
            "profileOverlay"
        );

    overlay.classList.add(
        "open"
    );

    await loadProfile();

    await loadProfileTab(
        "upgrades"
    );
}


function closeProfile(event) {

    if (
        event &&
        event.target !== event.currentTarget
    ) {
        return;
    }

    document
        .getElementById(
            "profileOverlay"
        )
        .classList.remove(
            "open"
        );
}


/* =========================================
   PROFILE TABS
========================================= */

async function loadProfileTab(
    type,
    button
) {

    if (button) {

        document
            .querySelectorAll(
                ".profile-tab"
            )
            .forEach(element => {

                element.classList.remove(
                    "active"
                );
            });

        button.classList.add(
            "active"
        );
    }


    const data =
        await api(
            "/api/history"
        );


    const container =
        document.getElementById(
            "profileHistory"
        );


    let items = [];


    if (type === "upgrades") {

        items =
            data.upgrades || [];

    } else if (
        type === "deposits"
    ) {

        items =
            (data.requests || [])
                .filter(
                    item =>
                        item.type ===
                        "deposit"
                );

    } else if (
        type === "withdraws"
    ) {

        items =
            (data.requests || [])
                .filter(
                    item =>
                        item.type ===
                        "withdraw"
                );
    }


    if (items.length === 0) {

        container.innerHTML = `
            <div class="profile-empty">
                Здесь пока ничего нет
            </div>
        `;

        return;
    }


    container.innerHTML =
        items
            .map(item => {

                if (
                    type ===
                    "upgrades"
                ) {

                    return `
                        <div class="
                            profile-history-item
                        ">

                            <div class="
                                profile-history-title
                            ">
                                ${escapeHTML(
                                    item.option
                                )}
                                ·
                                ${
                                    item.result ===
                                    "win"
                                        ? "Выигрыш"
                                        : "Проигрыш"
                                }
                            </div>

                            <div class="
                                profile-history-info
                            ">
                                Сумма:
                                ${formatNumber(
                                    item.amount
                                )}
                                ·
                                Выплата:
                                ${formatNumber(
                                    item.reward
                                )}
                            </div>

                        </div>
                    `;
                }


                return `
                    <div class="
                        profile-history-item
                    ">

                        <div class="
                            profile-history-title
                        ">
                            ${
                                item.type ===
                                "deposit"
                                    ? "Deposit"
                                    : "Withdraw"
                            }
                        </div>

                        <div class="
                            profile-history-info
                        ">
                            Сумма:
                            ${formatNumber(
                                item.amount
                            )}

                            <br>

                            Ник:
                            ${escapeHTML(
                                item.game_username
                            )}

                            <br>

                            Статус:
                            ${escapeHTML(
                                item.status
                            )}
                        </div>

                    </div>
                `;
            })
            .join("");
}


/* =========================================
   LOGOUT
========================================= */

async function logout() {

    try {

        await api(
            "/api/logout",
            {
                method: "POST"
            }
        );

        location.reload();

    } catch (error) {

        console.error(error);
    }
}


/* =========================================
   HTML ESCAPE
========================================= */

function escapeHTML(value) {

    return String(value ?? "")
        .replace(
            /&/g,
            "&amp;"
        )
        .replace(
            /</g,
            "&lt;"
        )
        .replace(
            />/g,
            "&gt;"
        )
        .replace(
            /"/g,
            "&quot;"
        )
        .replace(
            /'/g,
            "&#039;"
        );
}


/* =========================================
   INITIALIZATION
========================================= */

window.addEventListener(
    "resize",
    () => {
        drawWheel();
    }
);


document.addEventListener(
    "DOMContentLoaded",
    () => {

        drawWheel();

        checkAuth();

    }
);