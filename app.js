 const firebaseConfig = {
                apiKey: "AIzaSyCH0YSVkk4jJWQVV1bmFb_BdLX_ftas7FI",
                authDomain: "belahasana404.firebaseapp.com",
                projectId: "belahasana404",
                storageBucket: "belahasana404.firebasestorage.app",
                messagingSenderId: "94753126610",
                appId: "1:94753126610:web:01464959716de83989950b",
                measurementId: "G-VKB3R3QDH2",
            };
            firebase.initializeApp(firebaseConfig);
            const auth = firebase.auth(),
                db = firebase.firestore();
            db.settings({
                experimentalForceLongPolling: !0,
                merge: !0,
            });
let currentJournalist = null;

            function esc(e) {
                return String(e ?? "")
                    .replace(/&/g, "&amp;")
                    .replace(/</g, "&lt;")
                    .replace(/>/g, "&gt;")
                    .replace(/"/g, "&quot;")
                    .replace(/'/g, "&#39;");
            }

            function safeLink(e) {
                try {
                    const t = new URL(e);
                    return "http:" === t.protocol || "https:" === t.protocol ? e : "#";
                } catch {
                    return "#";
                }
            }

            function isValidHttpUrl(e) {
                try {
                    const t = new URL(e);
                    return "http:" === t.protocol || "https:" === t.protocol;
                } catch {
                    return !1;
                }
            }
            async function fetchWithTimeout(e, t = 8e3) {
                const n = new AbortController(),
                    r = setTimeout(() => n.abort(), t);
                try {
                    return await fetch(e, {
                        signal: n.signal,
                    });
                } finally {
                    clearTimeout(r);
                }
            }

            function loginGoogle() {
                const e = new firebase.auth.GoogleAuthProvider();
                auth.signInWithPopup(e).catch((e) => alert("تعذر تسجيل الدخول: " + e.message));
            }
            async function registerJournalist(e) {
                e.preventDefault();
                const t = auth.currentUser;
                if (!t) return alert("يرجى تسجيل الدخول أولاً");
                const n = document.getElementById("jName").value.trim(),
                    r = document.getElementById("jPressId").value.trim(),
                    o = document.getElementById("jPhoto").value.trim();
                if (!n || !r || !o) return alert("أكمل جميع الحقول");
                if (!isValidHttpUrl(o)) return alert("رابط الصورة غير صالح");
                try {
                    (await db.collection("journalists").doc(t.uid).set({
                        uid: t.uid,
                        email: t.email,
                        name: n,
                        pressId: r,
                        photo: o,
                        status: "pending",
                        agreedToTerms: !0,
                        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                    }),
                        alert(
                            "تم إرسال طلبك بنجاح! سيتم تفعيل حسابك بعد مراجعة الرقم الصحافي من قبل الإدارة.",
                        ),
                        closeModal("regModal"));
                } catch (e) {
                    (console.error("registerJournalist:", e),
                        alert("تعذر إرسال الطلب: " + e.message));
                }
            }
            async function publishReport() {
                if (!currentJournalist || "active" !== currentJournalist.status)
                    return alert("غير مصرح لك بالنشر.");
                const e = document.getElementById("reportTitle").value.trim(),
                    t = document.getElementById("reportContent").value.trim(),
                    n = document.getElementById("reportImage").value.trim();
                if (!e || !t) return alert("يرجى إدخال العنوان والمحتوى");
                if (n && !isValidHttpUrl(n)) return alert("رابط الصورة غير صالح");
                try {
                    (await db.collection("news_reports").add({
                        title: e,
                        image: n,
                        content: t,
                        isBreaking: document.getElementById("reportIsBreaking").checked,
                        authorUid: auth.currentUser.uid,
                        authorName: currentJournalist.name,
                        authorPhoto: currentJournalist.photo,
                        pressId: currentJournalist.pressId,
                        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                    }),
                        (document.getElementById("reportTitle").value = ""),
                        (document.getElementById("reportContent").value = ""),
                        (document.getElementById("reportImage").value = ""),
                        (document.getElementById("reportIsBreaking").checked = !1),
                        alert("تم نشر التقرير بنجاح"));
                } catch (e) {
                    (console.error("publishReport:", e), alert("تعذر النشر: " + e.message));
                }
            }

            /* ============================================================
               إدارة مشغّلات الفيديو والبث المباشر (HLS + تقسيم الشاشة)
               ============================================================ */

               // ✅ مصفوفة تدمير شاملة بدل currentHls المفرد
          // ✅ مصفوفة تدمير شاملة بدل currentHls المفرد
const activeHlsInstances = [];
let currentGeneration = 0;

function destroyAllHlsInstances() {
    while (activeHlsInstances.length > 0) {
        const hls = activeHlsInstances.pop();
        try {
            hls.destroy();
        } catch (err) {
            console.warn("[HLS] destroy failed:", err);
        }
    }
}

// 🔹 رابط البروكسي الخاص بك على Cloudflare
const PROXY_BASE = "https://broad-king-d9ca.gannaharfile.workers.dev";

/* إنشاء مشغّل واحد (YouTube / HLS / MP4) داخل عنصر */
function createStreamPlayer(container, streamUrl, options = {}) {
    const {
        muted = false,
        autoplay = true,
        generation = currentGeneration,
    } = options;

    const r = safeLink(streamUrl);
    if (r === "#") {
        container.innerHTML =
            '<p style="text-align:center; padding-top:20%; color:#888;">رابط غير صالح</p>';
        return;
    }

    // 1) يوتيوب
    const yt = r.match(
        /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    );
    if (yt && yt[1]) {
        const muteParam = muted ? "&mute=1" : "";
        container.innerHTML = `<iframe src="https://www.youtube.com/embed/${yt[1]}?rel=0&autoplay=${
            autoplay ? 1 : 0
        }${muteParam}"
            allowfullscreen allow="autoplay; encrypted-media"
            style="width:100%;height:100%;border:0;"></iframe>`;
        return;
    }

    // 2) بث HLS (.m3u8) عبر البروكسي
    if (r.includes(".m3u8")) {
        const cleanProxy = PROXY_BASE.replace(/\/+$/, "");
        const streamUrlFinal = cleanProxy
            ? `${cleanProxy}?url=${encodeURIComponent(r)}`
            : r;

        const videoId = "hlsVideo_" + Math.random().toString(36).slice(2);
        container.innerHTML = `<video id="${videoId}" controls playsinline ${
            autoplay ? "autoplay" : ""
        } ${muted ? "muted" : ""}
            referrerpolicy="no-referrer"
            style="width:100%;height:100%;background:#000;object-fit:contain;"></video>`;
        const videoEl = document.getElementById(videoId);

        if (typeof Hls !== "undefined" && Hls.isSupported()) {
            const hls = new Hls({
                startLevel: -1,
                capLevelToPlayerSize: true,
                maxBufferLength: 30,
                maxMaxBufferLength: 60,
                xhrSetup: (xhr) => {
                    xhr.withCredentials = false;
                },
            });
            activeHlsInstances.push(hls);
            hls.loadSource(streamUrlFinal);
            hls.attachMedia(videoEl);
            hls.on(Hls.Events.MANIFEST_PARSED, () => {
                if (generation !== currentGeneration) return;
                videoEl.play().catch(() => {});
            });
            hls.on(Hls.Events.ERROR, (event, data) => {
                if (generation !== currentGeneration) return;
                if (!data.fatal) return;
                if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
                    try {
                        hls.recoverMediaError();
                    } catch (e) {}
                    return;
                }
                container.innerHTML =
                    '<p style="text-align:center;padding-top:20%;color:#c00;">' +
                    (PROXY_BASE
                        ? "تعذّر الاتصال بالبث عبر البروكسي"
                        : "البث محجوب بسبب CORS. يلزم إعداد بروكسي.") +
                    "</p>";
            });
        } else if (videoEl.canPlayType("application/vnd.apple.mpegurl")) {
            videoEl.src = streamUrlFinal;
            videoEl.addEventListener("error", () => {
                container.innerHTML =
                    '<p style="text-align:center;padding-top:20%;color:#c00;">تعذّر تشغيل البث المباشر</p>';
            });
        } else {
            container.innerHTML =
                '<p style="text-align:center;padding-top:20%;color:#c00;">المتصفح لا يدعم البث المباشر</p>';
        }
        return;
    }

    // 3) روابط Cloudinary المحسّنة
    let finalUrl = r;
    if (
        r.includes("cloudinary.com") &&
        r.includes("/upload/") &&
        !r.includes("q_auto")
    ) {
        finalUrl = r.replace("/upload/", "/upload/q_auto,f_auto,w_1280/");
    }

    // 4) فيديو عادي
    container.innerHTML = `<video src="${esc(finalUrl)}" controls playsinline ${
        autoplay ? "autoplay" : ""
    } ${muted ? "muted" : ""} preload="metadata"
        style="width:100%;height:100%;background:#000;object-fit:contain;"></video>`;
}

/* التشغيل الرئيسي — يقبل كائن الفيديو كاملاً */
function playVideo(videoData) {
    window.currentPlayingVideoData = videoData;
    if (window.isAdhanPlaying) return;

    const n = document.getElementById("mainVideoPlayer");
    document.getElementById("currentVideoTitle").textContent =
        videoData.title || "";

    // 1) نظّف كل المشغّلات السابقة فوراً
    destroyAllHlsInstances();
    const myGen = ++currentGeneration;

    // 2) وضع الشاشة المقسمة (2-4 قنوات)
    if (
        videoData.isSplit &&
        Array.isArray(videoData.streams) &&
        videoData.streams.length >= 2
    ) {
        const streams = videoData.streams.slice(0, 4);
        const gridClass = streams.length === 2 ? "grid-2" : "grid-4";

        n.innerHTML = `<div class="split-screen ${gridClass}">${streams
            .map(
                (s, i) => `
            <div class="split-cell" data-stream-index="${i}">
                <div class="split-media"></div>
                <div class="split-label">${esc(
                    s.title || "قناة " + (i + 1),
                )}</div>
            </div>`,
            )
            .join("")}</div>`;

        streams.forEach((s, i) => {
            const cell = n.querySelector(
                `.split-cell[data-stream-index="${i}"] .split-media`,
            );
            if (!cell) return;
            createStreamPlayer(cell, s.url, {
                muted: i > 0, // القناة الرئيسية فقط بالصوت
                autoplay: true,
                generation: myGen,
            });
        });
        return;
    }

    // 3) وضع الفيديو الواحد (السلوك القديم)
    createStreamPlayer(n, videoData.videoUrl, {
        muted: false,
        autoplay: true,
        generation: myGen,
    });
}

            async function fetchSourceItems(e) {
                try {
                    const t = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(e)}`,
                        n = await fetchWithTimeout(t, 1e4);
                    if (n.ok) {
                        const t = await n.json();
                        if ("ok" === t.status && Array.isArray(t.items) && t.items.length > 0)
                            return t.items.slice(0, 5).map((e) => ({
                                title: e.title || "بدون عنوان",
                                link: safeLink(e.link),
                            }));
                        console.warn("rss2json error:", t.message || t.status, "for", e);
                    } else console.warn("rss2json HTTP", n.status, "for", e);
                } catch (t) {
                    console.warn("rss2json failed:", t.message, "for", e);
                }
                try {
                    const t = `https://corsproxy.io/?url=${encodeURIComponent(e)}`,
                        n = await fetchWithTimeout(t, 1e4);
                    if (!n.ok) throw new Error(`Proxy HTTP ${n.status}`);
                    const r = await n.text(),
                        o = new DOMParser().parseFromString(r, "application/xml");
                    if (o.querySelector("parsererror")) throw new Error("XML parse error");
                    const a = Array.from(o.querySelectorAll("item, entry")).slice(0, 5);
                    if (0 === a.length) throw new Error("لم يتم العثور على أخبار في الرابط");
                    return a.map((e) => {
                        const t =
                                e.querySelector("title")?.textContent?.trim() ||
                                "بدون عنوان",
                            n =
                                e.querySelector('link[rel="alternate"]') ||
                                e.querySelector("link");
                        return {
                            title: t,
                            link: safeLink(
                                n?.getAttribute("href") || n?.textContent?.trim() || "#",
                            ),
                        };
                    });
                } catch (t) {
                    throw (
                        console.warn("corsproxy failed:", t.message, "for", e), t
                    );
                }
            }

            async function loadRSSFeeds() {
                const e = document.getElementById("rssFeed");
                let t;
                e.innerHTML =
                    '<p style="color:var(--text-muted);">جاري جلب الأخبار العالمية...</p>';
                try {
                    t = await db.collection("rss_sources").where("isActive", "==", !0).get();
                } catch (t) {
                    return (
                        console.error("rss_sources fetch:", t),
                        void (e.innerHTML =
                            '<p style="color:var(--text-muted);">تعذر تحميل المصادر: ' +
                            esc(t.message) +
                            "</p>")
                    );
                }
                if (t.empty)
                    return void (e.innerHTML =
                        '<p style="color:var(--text-muted);">لا توجد مصادر RSS مفعلة حالياً. أضف مصدراً من لوحة الإدارة.</p>');
                const n = await Promise.allSettled(
                    t.docs.map(async (e) => {
                        const t = e.data(),
                            n = t.url?.trim();
                        if (!n) throw new Error("Missing URL");
                        return {
                            source: t,
                            items: await fetchSourceItems(n),
                        };
                    }),
                );
                let r = "",
                    o = 0;
                (n.forEach((e) => {
                    if ("fulfilled" !== e.status) return void o++;
                    const { source: t, items: n } = e.value;
                    n.forEach((e) => {
                        r += `            <div class="rss-item">              <span class="rss-source">${esc(t.name)}</span>              <a href="${esc(e.link)}" target="_blank" rel="noopener noreferrer">${esc(e.title)}</a>            </div>`;
                    });
                }),
                    (e.innerHTML =
                        r ||
                        `<p style="color:var(--text-muted);">تعذر تحميل الأخبار من ${o} مصدر. تحقق من صحة روابط RSS في لوحة الإدارة، أو من اتصالك بالإنترنت.</p>`));
            }

         function openModal(e) {
    document.getElementById(e).style.display = "flex";
}

function closeModal(e) {
    document.getElementById(e).style.display = "none";
}
function getVideoThumbnail(r) {
    if (r.thumbnail && typeof r.thumbnail === "string") {
        return r.thumbnail;
    }

    const rawData = JSON.stringify(r);

    // 1. YouTube
    const ytMatch = rawData.match(
        /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
    );
    if (ytMatch?.[1]) {
        return `https://i.ytimg.com/vi/${ytMatch[1]}/hqdefault.jpg`;
    }

    // 2. Cloudinary
    const cldMatch = rawData.match(
        /https?:\/\/res\.cloudinary\.com\/[^"'\s]+?\.(?:mp4|webm|mov|m3u8)(?:\?[^"'\s]*)?/
    );
    if (cldMatch?.[0]) {
        return cldMatch[0]
            .replace("/video/upload/", "/video/upload/so_1,w_400,c_fill/")
            .replace(/\.(mp4|webm|mov|m3u8)(\?.*)?$/i, ".jpg");
    }

    return "";
}


(auth.onAuthStateChanged(async (e) => {
    const t = document.getElementById("authNotice");
    if (e) {
        t.textContent = `مسجل كـ: ${e.email}`;
        try {
            const t = await db.collection("journalists").doc(e.uid).get();
            if (t.exists) {
                const e = t.data();
                "active" === e.status
                    ? ((currentJournalist = e),
                      (document.getElementById("publishSection").style.display =
                          "block"),
                      (document.getElementById("openRegModalBtn").textContent =
                          `مرحباً، ${e.name} (مفعل)`))
                    : "pending" === e.status
                      ? (document.getElementById("openRegModalBtn").textContent =
                            "طلبك قيد المراجعة")
                      : "disabled" === e.status &&
                        ((document.getElementById("openRegModalBtn").textContent =
                            "تم إيقاف صلاحية النشر"),
                        (document.getElementById("openRegModalBtn").style.background =
                            "#555"));
            }
        } catch (e) {
            console.error("auth check:", e);
        }
    } else
        t.innerHTML =
            'يجب تسجيل الدخول بحساب جوجل أولاً لتقديم طلب صحافي: <button type="button" onclick="loginGoogle()" style="padding:4px 10px; margin-top:5px;">تسجيل الدخول عبر Google</button>';
}),
  db
    .collection("news_reports")
    .orderBy("createdAt", "desc")
    .limit(20)
    .onSnapshot(
        (e) => {
            const t = document.getElementById("reportsFeed"),
                n = document.getElementById("breakingTicker"),
                r = [];
            t.innerHTML = e.docs
                .map((doc) => {
                    const data = doc.data();
                    data.isBreaking && r.push(`🔴 ${data.title} (${data.authorName})`);
                    const authorImg = safeLink(data.authorPhoto || ""),
                        reportImg = safeLink(data.image || "");
                    return `
                    <article class="card" id="news-${esc(doc.id)}">
                      <div class="journalist-badge">
                        ${"#" !== authorImg ? `<img src="${esc(authorImg)}" alt="صورة الصحافي" onerror="this.style.display='none'">` : ""}
                        <div>
                          <strong>${esc(data.authorName)}</strong>
                          <span class="press-id">بطاقة رقم: ${esc(data.pressId)}</span>
                        </div>
                      </div>
                      <h3 style="margin-bottom:8px;">${esc(data.title)}</h3>
                      ${"#" !== reportImg ? `<img src="${esc(reportImg)}" class="report-img" alt="صورة الخبر" onerror="this.style.display='none'">` : ""}
                      <p style="color:#c9d1d9; white-space:pre-line;">${esc(data.content)}</p>
                      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px; gap:10px; flex-wrap:wrap; border-top:1px solid rgba(255,255,255,0.1); padding-top:10px;">
                        <small style="color:var(--text-muted);">* ينشر هذا التقرير على المسؤولية الشخصية للصحافي.</small>
                        <button type="button" class="btn-share-news" data-share-id="${esc(doc.id)}" data-share-title="${esc(data.title || '')}" style="background:#dc2626; color:#fff; border:none; padding:6px 14px; border-radius:6px; cursor:pointer; font-size:13px; display:inline-flex; align-items:center; gap:6px;">
                          <i class="fas fa-share-alt"></i> مشاركة الخبر
                        </button>
                      </div>
                    </article>`;
                })
                .join("");

            n.textContent = r.length
                ? r.join("   ***   ")
                : "لا توجد أخبار عاجلة حالياً";

            if (typeof scrollToSharedNews === "function") {
                scrollToSharedNews();
            }
        },
        (e) => console.error("news_reports listener:", e),
    ),

    db
        .collection("news_videos")
        .orderBy("createdAt", "desc")
        .onSnapshot(
            (e) => {
                const t = document.getElementById("videoPlaylist");
                t.innerHTML = "";
                let n = !0;
                e.forEach((e) => {
                    const r = e.data();

                    // ✅ مرّر الكائن كاملاً ليدعم وضع تقسيم الشاشة
                    if (n) {
                        playVideo(r);
                        n = !1;
                    }

                    const isSplit =
                        r.isSplit && Array.isArray(r.streams);
                    const badge = isSplit
                        ? `<span class="badge-split">مقسم (${r.streams.length})</span>`
                        : "";
                    const thumbUrl = getVideoThumbnail(r);

                    const o = document.createElement("div");
                    o.className = "video-item";
                    o.innerHTML = `
                        <div style="position:relative; background:#000; height:90px; display:flex; align-items:center; justify-content:center; border-radius:4px; overflow:hidden;">
                            ${thumbUrl && thumbUrl !== "#" ? `<img src="${esc(thumbUrl)}" alt="" loading="lazy" style="width:100%; height:100%; object-fit:cover;" onerror="this.style.display='none'">` : ""}
                            <div style="position:absolute; inset:0; background:rgba(0,0,0,0.35); display:flex; align-items:center; justify-content:center; color:var(--accent-red); font-weight:bold;">▶</div>
                        </div>
                        <h4>${badge}${esc(r.title)}</h4>`;
                    o.onclick = () => playVideo(r);
                    t.appendChild(o);
                });
            },
            (e) => console.error("news_videos listener:", e),
        ),
    document.addEventListener("DOMContentLoaded", loadRSSFeeds));
let timeOffset = 0;


            async function syncBeirutTime() {
                try {
                    const res = await fetch("https://timeapi.io");
                    if (!res.ok) throw new Error("HTTP error");
                    const data = await res.json();
                    const serverTime = new Date(data.dateTime).getTime();
                    timeOffset = serverTime - Date.now();
                } catch (e) {
                    timeOffset = 0;
                }
            }

            function updateHeaderDateTime() {
                const e = new Date(Date.now() + timeOffset);
                document.getElementById("day-name").textContent = new Intl.DateTimeFormat(
                    "ar-LB",
                    { weekday: "long" },
                ).format(e);
                const t = String(e.getDate()).padStart(2, "0"),
                    n = String(e.getMonth() + 1).padStart(2, "0"),
                    r = e.getFullYear();
                ((document.getElementById("gregorian-date").textContent = `${t}/${n}/${r}`),
                    (document.getElementById("hijri-date").textContent = new Intl.DateTimeFormat(
                        "ar-SA-u-ca-islamic",
                        {
                            day: "numeric",
                            month: "long",
                            year: "numeric",
                        },
                    )
                        .format(e)
                        .replace("هـ", "")
                        .trim()));
                const o = e
                    .toLocaleTimeString("en-US", {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                        hour12: !0,
                    })
                    .replace("AM", "ص")
                    .replace("PM", "م");
                document.getElementById("live-time").textContent = o;
            }
            (syncBeirutTime().then(updateHeaderDateTime),
                updateHeaderDateTime(),
                setInterval(updateHeaderDateTime, 1e3));

            // ✅ تنظيف الذاكرة عند مغادرة الصفحة
            window.addEventListener("beforeunload", destroyAllHlsInstances);
        
       

// ==========================================
// 1. دالة الإشعارات المستقلة (تعبئة القائمة + الجرس)
// ==========================================
(function () {
    const e = document.getElementById("notifList"),
        t = document.getElementById("notifBadge"),
        n = document.getElementById("bellBtn"),
        o = document.getElementById("notificationsDropdown");
    if (!n || !o) return;

    let a = 0,
        c = !0;

    // رابط الصوت الخام المباشر من مستودعك
    const notifSound = new Audio("https://github.com/leb-tube/BelaHasana404/raw/refs/heads/main/NOT-3.wav");
    notifSound.preload = "auto";
    notifSound.volume = 1.0;

    // تهيئة الصوت عند أول تفاعل للزائر لتجاوز حظر المتصفحات
    const unlockAudio = () => {
        notifSound.play().then(() => {
            notifSound.pause();
            notifSound.currentTime = 0;
        }).catch(() => {});
        document.removeEventListener("click", unlockAudio);
        document.removeEventListener("touchstart", unlockAudio);
    };
    document.addEventListener("click", unlockAudio);
    document.addEventListener("touchstart", unlockAudio);

    db.collection("news_reports")
        .orderBy("createdAt", "desc")
        .limit(10)
        .onSnapshot(
            function (snap) {
                snap.docChanges().forEach(function (change) {
                    if ("added" === change.type) {
                        const data = change.doc.data(),
                            docId = change.doc.id;
                        let timeStr = "الآن";
                        if (data.createdAt && "function" == typeof data.createdAt.toDate) {
                            timeStr = data.createdAt.toDate().toLocaleTimeString("ar-LB", {
                                hour: "2-digit",
                                minute: "2-digit",
                            });
                        }
                        const breakingBadge = data.isBreaking
                            ? '<span style="color:#e63946; font-weight:bold; margin-left:4px;">[عاجل]</span>'
                            : "";
                        const fallbackImg = "https://placehold.co";
                        const notifHtml = `
            <div class="eachNotificationHolder" id="notif-${docId}">
              <a class="openInNewTab" href="#news-${docId}" onclick="goToNewsCard(event, '${docId}')">
                <div class="imageHolder">
                  <img src="${data.image || fallbackImg}" alt="صورة الخبر" onerror="this.onerror=null; this.src='${fallbackImg}';" />
                </div>
                <div class="descriptionHolder">
                  <div class="innerDescriptionHolder">
                    <h4>${breakingBadge}${data.title || "تقرير صحافي جديد"}</h4>
                    <span class="time">${data.authorName ? data.authorName + " • " : ""}${timeStr}</span>
                  </div>
                </div>
              </a>
            </div>`;
                        if (c) {
                            if (e) e.insertAdjacentHTML("beforeend", notifHtml);
                        } else {
                            if (e) e.insertAdjacentHTML("afterbegin", notifHtml);
                            a++;
                            if (t) {
                                t.textContent = a;
                                t.style.display = "inline-block";
                            }
                            // تشغيل نغمة التنبيه فور وصول إشعار جديد
                            notifSound.currentTime = 0;
                            notifSound.play().catch(function () {});
                        }
                    }
                });
                c = !1;
            },
            function (err) {
                console.error("خطأ في جلب الإشعارات:", err);
            }
        );
})();


// ==========================================
// 3. دوال التمرير للخبر (من الإشعار أو من رابط المشاركة)
// ==========================================
window.goToNewsCard = function (e, newsId) {
    if (e) e.preventDefault();
    const dropdown = document.getElementById("notificationsDropdown");
    if (dropdown) dropdown.style.display = "none";

    const targetCard = document.getElementById(`news-${newsId}`);
    if (targetCard) {
        targetCard.scrollIntoView({ behavior: "smooth", block: "center" });
        targetCard.style.outline = "3px solid #dc2626";
        targetCard.style.transition = "outline 0.5s ease";
        setTimeout(() => {
            targetCard.style.outline = "none";
        }, 4000);
    }
};

let sharedNewsScrolled = false;
function scrollToSharedNews() {
    if (sharedNewsScrolled) return;
    const params = new URLSearchParams(window.location.search);
    const newsId = params.get("news");
    if (!newsId) return;

    const targetCard = document.getElementById(`news-${newsId}`);
    if (targetCard) {
        sharedNewsScrolled = true;
        setTimeout(() => {
            targetCard.scrollIntoView({ behavior: "smooth", block: "center" });
            targetCard.style.outline = "3px solid #dc2626";
            targetCard.style.transition = "outline 0.5s ease";
            setTimeout(() => {
                targetCard.style.outline = "none";
            }, 4000);
        }, 300);
    }
}


   // ==========================================
// إعادة تشغيل زر مواقيت الصلاة (prayer-dropdown)
// ==========================================
document.addEventListener("click", function (e) {
    const prayerBtn = e.target.closest("#prayer-dropdown-btn");
    const prayerMenu = document.getElementById("prayer-dropdown-menu");
    const prayerIframe = document.getElementById("prayer-iframe");

    if (!prayerBtn || !prayerMenu) return;

    // عند النقر على زر الصلاة
    if (prayerBtn.contains(e.target)) {
        e.stopPropagation();
        if (prayerIframe && !prayerIframe.src && prayerIframe.dataset.src) {
            prayerIframe.src = prayerIframe.dataset.src;
        }
        prayerMenu.classList.toggle("show");
        return;
    }

    // إغلاق قائمة الصلاة عند النقر خارجها
    if (!prayerMenu.contains(e.target)) {
        prayerMenu.classList.remove("show");
    }
});

        //****************قسم الاذان *********//
            // ========================================================
// نظام الأذان التلفزيوني التلقائي (عالمي + متجاوب + شريط سفلي)
// ========================================================
window.scheduledRules = [];
window.isAdhanPlaying = false;
let savedOriginalTitle = "";

// 1. جلب جداول الأذان الفعالة من Firestore
db.collection("scheduled_adhans")
  .where("isActive", "==", true)
  .onSnapshot((snapshot) => {
      window.scheduledRules = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      checkAdhanSchedules();
  });

// 2. التقاط موقع الزائر تلقائياً عبر IP (في الخلفية دون إزعاج)
let autoDetectedCoords = JSON.parse(localStorage.getItem("auto_ip_coords") || "null");
(async function detectVisitorLocationByIP() {
    if (sessionStorage.getItem("ip_checked")) return;
    sessionStorage.setItem("ip_checked", "true");
    try {
        const res = await fetch("https://ipapi.co");
        if (res.ok) {
            const data = await res.json();
            if (data.latitude && data.longitude) {
                autoDetectedCoords = { lat: data.latitude, lng: data.longitude, city: data.city };
                localStorage.setItem("auto_ip_coords", JSON.stringify(autoDetectedCoords));
            }
        }
    } catch (e) {}
})();

// 3. محرك حساب المواقيت العالمي (يتكيف مع المنطقة الزمنية لأي دولة)
const QuickPrayerEngine = {
    calculate(date, lat, lng, method) {
        const dtr = d => d * Math.PI / 180, rtd = r => r * 180 / Math.PI;
        const sin = d => Math.sin(dtr(d)), cos = d => Math.cos(dtr(d)), tan = d => Math.tan(dtr(d));
        const fixAngle = a => a - 360 * Math.floor(a / 360);
        const fixHour = a => a - 24 * Math.floor(a / 24);

        let y = date.getFullYear(), m = date.getMonth() + 1, d = date.getDate();
        if (m <= 2) { y -= 1; m += 12; }
        const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
        const jd = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;

        const D = jd - 2451545.0;
        const g = fixAngle(357.529 + 0.98560028 * D);
        const q = fixAngle(280.459 + 0.98564736 * D);
        const L = fixAngle(q + 1.915 * sin(g) + 0.020 * sin(2 * g));
        const e = 23.439 - 0.00000036 * D;
        const RA = rtd(Math.atan2(cos(e) * sin(L), cos(L))) / 15;
        const decl = rtd(Math.asin(sin(e) * sin(L)));

        // حساب معادلة الزمن بدقة بدون قفزة 12 ساعة
        let eqt = (q / 15) - fixHour(RA);
        if (eqt > 12) eqt -= 24;
        if (eqt < -12) eqt += 24;

        // حساب فرق التوقيت المحلي للمنطقة
        const isLebanon = (lat >= 33.0 && lat <= 34.7 && lng >= 35.0 && lng <= 36.7);
        const targetTZ = isLebanon ? "Asia/Beirut" : (Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Beirut");
        const str = date.toLocaleString("en-US", { timeZone: targetTZ, timeZoneName: "shortOffset" });
        const match = str.match(/GMT([+-]\d+)(?::(\d+))?/);
        const tz = !match ? (-date.getTimezoneOffset() / 60) : parseInt(match[1], 10) + (match[2] ? parseInt(match[2], 10) / 60 : 0);

        // وقت الظهر الدقيق
        const dhuhr = 12 + tz - (lng / 15) - eqt;

        const sunTime = (ang, ccw) => {
            const v = (-sin(ang) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat));
            if (v < -1 || v > 1) return NaN;
            const t = (1 / 15) * rtd(Math.acos(v));
            return dhuhr + (ccw ? -t : t);
        };

        const fmt = h => {
            if (isNaN(h)) return "--:--";
            h = fixHour(h + 0.5 / 60);
            return String(Math.floor(h)).padStart(2, "0") + ":" + String(Math.floor((h % 1) * 60)).padStart(2, "0");
        };

        const isShia = method === "shia";
        const asrAng = -rtd(Math.atan(1 / (1 + tan(Math.abs(lat - decl)))));

        return {
            fajr: fmt(sunTime(isShia ? 16 : 18, true)),
            dhuhr: fmt(dhuhr),
            asr: fmt(sunTime(asrAng, false)),
            maghrib: fmt(sunTime(isShia ? 4 : 0.833, false)),
            isha: fmt(sunTime(isShia ? 14 : 17, false))
        };
    }
};

// 4. جلب المواقيت واسم المنطقة للعرض في الشريط السفلي
function getCurrentPrayerTimes() {
    // 1. الأولوية الأولى: الأوقات المحسوبة والمحفوظة من صفحة المواقيت لهذا اليوم
    const synced = JSON.parse(localStorage.getItem("synced_prayer_times") || "null");
    if (synced && synced.date === new Date().toDateString() && synced.times) {
        return synced.times;
    }

    // 2. الأولوية الثانية: الحساب الفلكي التلقائي للزائر حسب GPS أو المدينة أو IP
    const cities = {
        beirut: { lat: 33.8938, lng: 35.5018 }, zahle: { lat: 33.8463, lng: 35.9020 },
        baalbek: { lat: 34.0047, lng: 36.2110 }, hermel: { lat: 34.3956, lng: 36.3847 },
        tripoli: { lat: 34.4367, lng: 35.8497 }, saida: { lat: 33.5571, lng: 35.3729 },
        tyre: { lat: 33.2705, lng: 35.2038 }, nabatieh: { lat: 33.3772, lng: 35.4836 }
    };
    const savedGps = JSON.parse(localStorage.getItem("prayer_custom_coords") || "null");
    const savedCityKey = localStorage.getItem("prayer_city");
    const savedMethod = localStorage.getItem("prayer_method") || "sunni";

    let coords = cities.beirut;
    if (savedGps && savedGps.lat) coords = savedGps;
    else if (savedCityKey && cities[savedCityKey]) coords = cities[savedCityKey];
    else if (autoDetectedCoords && autoDetectedCoords.lat) coords = autoDetectedCoords;

    return QuickPrayerEngine.calculate(new Date(), coords.lat, coords.lng, savedMethod);
}


function getDetectedLocationName() {
    const cityNamesAr = {
        beirut: "بيروت", zahle: "زحلة والبقاع", baalbek: "بعلبك", hermel: "الهرمل",
        tripoli: "طرابلس", saida: "صيدا", tyre: "صور", nabatieh: "النبطية"
    };
    const savedGps = JSON.parse(localStorage.getItem("prayer_custom_coords") || "null");
    if (savedGps && savedGps.lat) return "موقعك الجغرافي (GPS)";
    const savedCityKey = localStorage.getItem("prayer_city");
    if (savedCityKey && cityNamesAr[savedCityKey]) return cityNamesAr[savedCityKey];
    if (autoDetectedCoords && autoDetectedCoords.city) return autoDetectedCoords.city;
    return "بيروت";
}

// 5. دالة المراقبة والتشغيل التلفزيوني
window.checkAdhanSchedules = function() {
    if (!window.scheduledRules.length) return;
    const mainPlayer = document.getElementById("mainVideoPlayer");
    if (!mainPlayer) return;

    const now = new Date();
    const currentSecondsTotal = (now.getHours() * 3600) + (now.getMinutes() * 60) + now.getSeconds();
    const calculatedTimes = getCurrentPrayerTimes();

    let activeAdhan = null;
    for (const rule of window.scheduledRules) {
        const startTimeStr = rule.customTime || calculatedTimes[rule.prayerKey];
        if (!startTimeStr || startTimeStr === "--:--" || !startTimeStr.includes(":")) continue;

        const [h, m] = startTimeStr.split(":").map(Number);
        const extraSeconds = Number(rule.offsetSeconds) || 0;
        const startSecondsTotal = (h * 3600) + (m * 60) + extraSeconds;
        const endSecondsTotal = startSecondsTotal + ((Number(rule.durationMinutes) || 2) * 60);

        if (currentSecondsTotal >= startSecondsTotal && currentSecondsTotal < endSecondsTotal) {
            activeAdhan = rule;
            break;
        }
    }

    if (activeAdhan) {
        if (mainPlayer.dataset.adhanId !== activeAdhan.id) {
            window.isAdhanPlaying = true;
            mainPlayer.dataset.adhanId = activeAdhan.id;

            if (typeof destroyAllHlsInstances === "function") destroyAllHlsInstances();

            const titleEl = document.getElementById("currentVideoTitle");
            if (titleEl) {
                savedOriginalTitle = titleEl.textContent;
                titleEl.textContent = activeAdhan.title || "حان الآن موعد الأذان";
            }

            let mediaElementHTML = "";
            if (activeAdhan.videoUrl.includes("player.cloudinary.com")) {
                const sep = activeAdhan.videoUrl.includes("?") ? "&" : "?";
                mediaElementHTML = `<iframe src="${activeAdhan.videoUrl}${sep}autoplay=true" allow="autoplay; fullscreen; encrypted-media" allowfullscreen style="width:100%; height:100%; border:none; display:block;"></iframe>`;
            } else {
                mediaElementHTML = `<video src="${activeAdhan.videoUrl}" autoplay playsinline style="width:100%; height:100%; object-fit:contain; display:block;" onended="restoreOriginalStream()"></video>`;
            }

            const locationName = getDetectedLocationName();
            const methodLabel = (localStorage.getItem("prayer_method") === "shia") ? "توقيت الشيعة" : "توقيت السنة";

         mainPlayer.style.position = "relative";

mainPlayer.innerHTML = `
    ${mediaElementHTML}
    <div style="position:absolute; bottom:0; left:0; right:0; z-index:20; background:linear-gradient(90deg, rgba(15,23,42,0.92) 0%, rgba(30,41,59,0.92) 100%); color:#f8fafc; padding:7px 12px; font-size:12px; display:flex; justify-content:space-between; align-items:center; border-top:2px solid #d97706; pointer-events:none;">
        <span style="font-weight:bold; color:#fbbf24;">🕌 ${activeAdhan.title || "حان الآن موعد الأذان"}</span>
        <span style="color:#e2e8f0;">📍 حسب التوقيت المحلي: <strong>${locationName}</strong> (${methodLabel})</span>
    </div>
`;
        }
    } else if (window.isAdhanPlaying) {
        restoreOriginalStream();
    }
};

window.restoreOriginalStream = function() {
    const mainPlayer = document.getElementById("mainVideoPlayer");
    if (!mainPlayer || !window.isAdhanPlaying) return;

    delete mainPlayer.dataset.adhanId;
    window.isAdhanPlaying = false;

    if (window.currentPlayingVideoData && typeof playVideo === "function") {
        playVideo(window.currentPlayingVideoData);
    } else {
        const titleEl = document.getElementById("currentVideoTitle");
        if (titleEl && savedOriginalTitle) titleEl.textContent = savedOriginalTitle;
        mainPlayer.innerHTML = "";
    }
};

setInterval(window.checkAdhanSchedules, 1000);
 
//********************************//
       // ==========================================
// 1. إنشاء نافذة المشاركة المعزولة (بدون تضارب ستايل)
// ==========================================
(function () {
    function buildShareModal() {
        if (document.getElementById("ytubeShareOverlay")) return;

        const style = document.createElement("style");
        style.textContent = `
            #ytubeShareOverlay {
                position: fixed !important;
                top: 0 !important; left: 0 !important; right: 0 !important; bottom: 0 !important;
                background: rgba(0, 0, 0, 0.75) !important;
                z-index: 999999 !important;
                display: none;
                align-items: center !important;
                justify-content: center !important;
                padding: 15px !important;
                direction: rtl !important;
            }
            #ytubeShareBox {
                background: #161b22 !important;
                border: 1px solid rgba(255, 255, 255, 0.15) !important;
                border-radius: 14px !important;
                width: 100% !important;
                max-width: 400px !important;
                padding: 20px !important;
                color: #ffffff !important;
                box-shadow: 0 15px 40px rgba(0,0,0,0.6) !important;
                box-sizing: border-box !important;
            }
            .ytube-share-head {
                display: flex !important;
                justify-content: space-between !important;
                align-items: center !important;
                border-bottom: 1px solid rgba(255,255,255,0.1) !important;
                padding-bottom: 10px !important;
                margin-bottom: 12px !important;
            }
            .ytube-share-head h4 {
                margin: 0 !important;
                font-size: 16px !important;
                color: #fff !important;
            }
            #ytubeShareClose {
                background: rgba(255,255,255,0.1) !important;
                border: none !important;
                color: #fff !important;
                width: 30px !important;
                height: 30px !important;
                border-radius: 50% !important;
                font-size: 18px !important;
                cursor: pointer !important;
                line-height: 1 !important;
            }
            #ytubeShareNewsTitle {
                font-size: 13px !important;
                color: #9ca3af !important;
                margin: 0 0 15px !important;
                line-height: 1.5 !important;
            }
            .ytube-share-icons {
                display: grid !important;
                grid-template-columns: repeat(4, 1fr) !important;
                gap: 8px !important;
                margin-bottom: 16px !important;
            }
            .ytube-share-link {
                display: flex !important;
                flex-direction: column !important;
                align-items: center !important;
                gap: 6px !important;
                padding: 10px 4px !important;
                background: rgba(255,255,255,0.05) !important;
                border-radius: 10px !important;
                text-decoration: none !important;
                color: #fff !important;
                font-size: 12px !important;
                transition: background 0.15s ease, transform 0.1s ease !important;
            }
            .ytube-share-link:hover {
                background: rgba(255,255,255,0.12) !important;
                transform: translateY(-1px) !important;
            }
            .ytube-share-link i,
            .ytube-share-link svg {
                width: 42px !important;
                height: 42px !important;
                border-radius: 50% !important;
                display: flex !important;
                align-items: center !important;
                justify-content: center !important;
            }
            .ytube-share-link svg {
                padding: 10px !important;
                box-sizing: border-box !important;
            }
            .ytube-wa i, .ytube-wa svg { background: #25D366 !important; }
            .ytube-fb i, .ytube-fb svg { background: #1877F2 !important; }
            .ytube-x i,  .ytube-x svg  { background: #000000 !important; border: 1px solid #333 !important; }
            .ytube-tg i, .ytube-tg svg { background: #26A5E4 !important; }
            .ytube-copy-row {
                display: flex !important;
                background: #0d1117 !important;
                border: 1px solid rgba(255,255,255,0.15) !important;
                border-radius: 8px !important;
                padding: 4px !important;
                gap: 6px !important;
            }
            #ytubeShareUrlInput {
                flex: 1 !important;
                background: transparent !important;
                border: none !important;
                color: #9ca3af !important;
                font-size: 12px !important;
                padding: 6px 8px !important;
                outline: none !important;
                direction: ltr !important;
                min-width: 0 !important;
            }
            #ytubeCopyBtn {
                background: #dc2626 !important;
                color: #fff !important;
                border: none !important;
                border-radius: 6px !important;
                padding: 6px 14px !important;
                font-size: 12px !important;
                cursor: pointer !important;
                white-space: nowrap !important;
            }
        `;
        document.head.appendChild(style);

        const html = `
        <div id="ytubeShareOverlay">
            <div id="ytubeShareBox">
                <div class="ytube-share-head">
                    <h4>مشاركة الخبر</h4>
                    <button type="button" id="ytubeShareClose">&times;</button>
                </div>
                <p id="ytubeShareNewsTitle"></p>
                <div class="ytube-share-icons">
                    <a id="ytubeWaLink" href="#" target="_blank" rel="noopener" class="ytube-share-link ytube-wa">
                        <svg viewBox="0 0 24 24" fill="#fff" xmlns="http://www.w3.org/2000/svg"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38c1.45.79 3.08 1.21 4.79 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.8 14.02c-.24.68-1.4 1.31-1.94 1.36-.54.05-1.04.24-3.51-.73-2.97-1.17-4.86-4.2-5.01-4.4-.15-.2-1.2-1.6-1.2-3.05 0-1.45.76-2.16 1.03-2.46.27-.3.59-.37.78-.37.19 0 .39.01.56.01.18 0 .42-.07.66.5.24.57.83 2.03.9 2.18.07.15.12.32.02.52-.1.2-.15.32-.3.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.3.76 1.25 1.63 2.03 1.12 1 2.06 1.31 2.36 1.46.3.15.47.12.64-.07.17-.2.73-.85.93-1.15.2-.3.39-.25.66-.15.27.1 1.72.81 2.02.96.3.15.49.22.56.35.07.13.07.74-.17 1.42z"/></svg>
                        <span>واتساب</span>
                    </a>
                    <a id="ytubeFbLink" href="#" target="_blank" rel="noopener" class="ytube-share-link ytube-fb">
                        <svg viewBox="0 0 24 24" fill="#fff" xmlns="http://www.w3.org/2000/svg"><path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.85c0-2.52 1.49-3.91 3.78-3.91 1.09 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.78-1.63 1.57v1.88h2.78l-.45 2.91h-2.33V22c4.78-.76 8.44-4.92 8.44-9.94z"/></svg>
                        <span>فيسبوك</span>
                    </a>
                    <a id="ytubeXLink" href="#" target="_blank" rel="noopener" class="ytube-share-link ytube-x">
                        <svg viewBox="0 0 24 24" fill="#fff" xmlns="http://www.w3.org/2000/svg"><path d="M18.24 2.25h3.31l-7.23 8.26 8.5 11.24h-6.66l-5.21-6.82-5.97 6.82H1.67l7.73-8.84L1.25 2.25h6.83l4.71 6.23 5.45-6.23zm-1.16 17.52h1.83L7.01 4.13H5.05l12.03 15.64z"/></svg>
                        <span>منصة X</span>
                    </a>
                    <a id="ytubeTgLink" href="#" target="_blank" rel="noopener" class="ytube-share-link ytube-tg">
                        <svg viewBox="0 0 24 24" fill="#fff" xmlns="http://www.w3.org/2000/svg"><path d="M21.94 4.3l-3.32 15.66c-.25 1.1-.9 1.37-1.83.85l-5.05-3.72-2.44 2.35c-.27.27-.5.5-1.02.5l.36-5.15 9.37-8.47c.41-.36-.09-.56-.63-.2L6.02 13.4l-4.98-1.56c-1.08-.34-1.1-1.08.23-1.6L20.53 3.1c.9-.33 1.69.22 1.41 1.2z"/></svg>
                        <span>تيليغرام</span>
                    </a>
                </div>
                <div class="ytube-copy-row">
                    <input type="text" id="ytubeShareUrlInput" readonly>
                    <button type="button" id="ytubeCopyBtn">نسخ الرابط</button>
                </div>
            </div>
        </div>`;
        document.body.insertAdjacentHTML("beforeend", html);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", buildShareModal);
    } else {
        buildShareModal();
    }
})();

// ==========================================
// 2. مستمع النقر النظيف (بدون تعطيل بقية الأزرار)
// ==========================================
document.addEventListener("click", function (e) {
    // أ) زر الجرس (الإشعارات)
    const bell = e.target.closest("#bellBtn");
    const dropdown = document.getElementById("notificationsDropdown");
    const badge = document.getElementById("notifBadge");

    if (bell && dropdown) {
        e.preventDefault();
        const isClosed = dropdown.style.display === "none" || getComputedStyle(dropdown).display === "none";
        dropdown.style.display = isClosed ? "block" : "none";
        if (isClosed && badge) badge.style.display = "none";
        return;
    }

    if (dropdown && !dropdown.contains(e.target)) {
        dropdown.style.display = "none";
    }

    // ب) زر مشاركة الخبر
    const shareBtn = e.target.closest(".btn-share-news");
    if (shareBtn) {
        e.preventDefault();
        const newsId = shareBtn.dataset.shareId;
        const title = shareBtn.dataset.shareTitle || "خبر عاجل عبر Y-TUBE";

        const url = new URL(window.location.origin + window.location.pathname);
        url.searchParams.set("news", newsId);
        const shareUrl = url.toString();

        const encUrl = encodeURIComponent(shareUrl);
        const encText = encodeURIComponent(`🔴 ${title}\n`);

        const overlay = document.getElementById("ytubeShareOverlay");
        if (overlay) {
            document.getElementById("ytubeShareNewsTitle").textContent = title;
            document.getElementById("ytubeShareUrlInput").value = shareUrl;

            // روابط المشاركة الحقيقية (تم تصحيحها)
            document.getElementById("ytubeWaLink").href =
                `https://api.whatsapp.com/send?text=${encText}${encUrl}`;
            document.getElementById("ytubeFbLink").href =
                `https://www.facebook.com/sharer/sharer.php?u=${encUrl}`;
            document.getElementById("ytubeXLink").href =
                `https://twitter.com/intent/tweet?text=${encText}&url=${encUrl}`;
            document.getElementById("ytubeTgLink").href =
                `https://t.me/share/url?url=${encUrl}&text=${encText}`;

            const copyBtn = document.getElementById("ytubeCopyBtn");
            if (copyBtn) copyBtn.textContent = "نسخ الرابط";

            overlay.style.setProperty("display", "flex", "important");
        }
        return;
    }

    // ج) إغلاق نافذة المشاركة
    const overlay = document.getElementById("ytubeShareOverlay");
    if (overlay && (e.target.closest("#ytubeShareClose") || e.target === overlay)) {
        overlay.style.setProperty("display", "none", "important");
        return;
    }

    // د) نسخ الرابط
    const copyBtn = e.target.closest("#ytubeCopyBtn");
    if (copyBtn) {
        const input = document.getElementById("ytubeShareUrlInput");
        if (input) {
            navigator.clipboard.writeText(input.value).then(() => {
                copyBtn.textContent = "تم النسخ ✓";
                setTimeout(() => (copyBtn.textContent = "نسخ الرابط"), 2000);
            }).catch(() => {
                input.select();
                document.execCommand("copy");
                copyBtn.textContent = "تم النسخ ✓";
                setTimeout(() => (copyBtn.textContent = "نسخ الرابط"), 2000);
            });
        }
    }
});

         const rtlLangs = ["ar", "he", "iw", "fa", "ur", "ps", "sd", "ug", "yi", "ckb", "dv"];
            let googleSelectElement = null;

            function getSavedLanguage() {
                const e = document.cookie.match(/(?:^|;\s*)googtrans=\/ar\/([^;]+)/);
                return e ? e[1] : "ar";
            }
            const initialLang = getSavedLanguage();

            function googleTranslateElementInit() {
                new google.translate.TranslateElement(
                    {
                        pageLanguage: "ar",
                        autoDisplay: !1,
                    },
                    "google_translate_element",
                );
                const e = setInterval(() => {
                    const t = document.querySelector("select.goog-te-combo");
                    t &&
                        t.options.length > 1 &&
                        (clearInterval(e), (googleSelectElement = t), populateCustomSelect(t));
                }, 200);
            }

            function populateCustomSelect(e) {
                const t = document.getElementById("custom-lang-select");
                if (!t) return;
                Array.from(e.options).forEach((e) => {
                    if (e.value && "ar" !== e.value) {
                        const o = document.createElement("option");
                        ((o.value = e.value), (o.textContent = e.textContent), t.appendChild(o));
                    }
                });
                const o = getSavedLanguage();
                ((t.value = o),
                    (document.documentElement.dir = rtlLangs.includes(o) ? "rtl" : "ltr"));
            }

            function changeLanguage(e) {
                if (
                    ((document.documentElement.dir = rtlLangs.includes(e) ? "rtl" : "ltr"),
                    "ar" === e)
                ) {
                    const e = location.hostname,
                        t = e.split(".").slice(-2).join(".");
                    return (
                        [
                            "googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;",
                            `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=${e};`,
                            `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=.${e};`,
                            `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=.${t};`,
                        ].forEach((e) => (document.cookie = e)),
                        void location.reload()
                    );
                }
                googleSelectElement &&
                    ((googleSelectElement.value = e),
                    googleSelectElement.dispatchEvent(
                        new Event("change", {
                            bubbles: !0,
                        }),
                    ));
            }
            ((document.documentElement.dir = rtlLangs.includes(initialLang) ? "rtl" : "ltr"),
                (function () {
                    const e = document.createElement("script");
                    ((e.src =
                        "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit"),
                        (e.async = !0),
                        document.body.appendChild(e));
                })());
 
