// SnowFall — снег на домашнем экране (Cyanide QuickLoader, iPhone 15 Pro Max, iOS 27.0)
// Слой: обои → снег → иконки и виджеты. Держатель (tag 1337) вставляется в окно домашнего экрана
// (SBHomeScreenWindow) нативные CAEmitterLayer: частицы живут в render server без JS-таймеров,
// скрипт отрабатывает один раз (лимит QuickLoader 15 с, поэтому число remote-вызовов сжато).
// Ограничения: событие открытия приложения/выключения экрана из QuickLoader недоступно — эффект
// привязан к окну домашнего экрана и скрывается вместе с ним; пока окно скрыто, система не рисует
// кадры. Повторное применение удаляет старый держатель по tag 1337 — дубликатов нет.
// Пресеты: snow, blizzard, sakura, leaves, rain, fireflies, ash, stardust.
//
// @param: switch | snow_enabled | Включить SnowFall | true
// @param: text | snow_preset | Пресет (snow, blizzard, sakura, leaves, rain, fireflies, ash, stardust) | snow
// @param: slider | snow_count | Частиц | 80 | 10-300
// @param: slider | snow_speed | Скорость | 1 | 0.2-3
// @param: slider | snow_size | Размер, pt | 1 | 0.5-4
// @param: slider | snow_wind | Ветер | 0.3 | -2-2
// @param: slider | snow_opacity | Непрозрачность, % | 80 | 0-100
// @param: switch | snow_over_icons | Снег поверх иконок | false

(function () {
    "use strict";
    var cfg_enabled = (typeof snow_enabled !== "undefined") ? !!snow_enabled : true;
    var cfg_preset = (typeof snow_preset !== "undefined") ? String(snow_preset).trim().toLowerCase() : "snow";
    var cfg_count = (typeof snow_count !== "undefined") ? Number(snow_count) : 80;
    var cfg_speed = (typeof snow_speed !== "undefined") ? Number(snow_speed) : 1;
    var cfg_size = (typeof snow_size !== "undefined") ? Number(snow_size) : 1;
    var cfg_wind = (typeof snow_wind !== "undefined") ? Number(snow_wind) : 0.3;
    var cfg_opacity = (typeof snow_opacity !== "undefined") ? Number(snow_opacity) : 80;
    var cfg_over = (typeof snow_over_icons !== "undefined") ? !!snow_over_icons : false;

    var SPR_DOT = "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAABFElEQVR4nKWT0YrCUAxEj+XuVkVFF3YfBJ/8/x9TWIt1bV2llZQJBGkRMSBtTWbuZJI7atuWgUhApvcGuA0VPcYEGAN5yBv4AtRANUSQATNgoecU+FDuCpyBE3DUs3kkmAFf+i2BuVSg00ugCBgjIgXZC4F/gG9gpf+R7APwGVoyVZUTjKVgKfBaRKYCne5k/2rnzwmSpE4FWAm8EZnFPig5qrYzOcm8JMNynTQXeBs8KpTLVdthM96MFJbkKrcr9eyyvYVSuYtqDdOksCRnFR2CYUUwcadcqVrD3HwKtZajCKOqesa4V81JGJzA3fVvG5V99y3Sr3LdSsdNNFYLa8kkPlvlLkY9t/Gly9RHECf09DrfARKRY5D2C3nNAAAAAElFTkSuQmCC";
    var SPR_PETAL = "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAb0lEQVR4nGNgGGjAiE/y////W+AKGRl9sKlhIkYzNj5eA/7///8an8vwGvAfovkkMa7CMOA/ETajq2EiRTM2tUwMFAImGIORkVGUWE3IaplwSRCjGcMAJAXmDFgAtsTEhEMh0d7BGYjotuFKygMPALouKRhNLlfqAAAAAElFTkSuQmCC";
    var SPR_STREAK = "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAcCAYAAABGdB6IAAAAeklEQVR4nI2R2wbDQBRFdyIPMbkp/f//K6FylbeJXauEHprFcljOMGOKnLOulMwGVRGezM2hlvQgvBwGNINDj6Z36NB0YWjRtNX1DpKacCOhSeGR9HdjQ/N53I5mv7exolnDIz8bC5olDDOa2WFCMzkckt6E4/tRI1MnQ1EqVST71RIAAAAASUVORK5CYII=";
    var SPR_RING = "iVBORw0KGgoAAAANSUhEUgAAABIAAAASCAYAAABWzo5XAAABN0lEQVR4nK2UMWrDQBBFn6S4iwPGBhGBcekmpHLjC6TSGXKBnCcXSJ/OVS7gJlVIo9IYFAwOBludiBQG/oZFOMjGGlgkzcz/O7N/VkFd13RhVy3xHhDp/QcozyXqAyNgCFzLVwDfwBY4tBGFQAxMgTs9Y8U2QAZ86mnflQMGjTO6BWbAA5ACFlwpNrF8YAG8Ae/A17GK+qrASJ6AF2AJ5IonwFwx1F7h2vSJRmonFckr8AHsFB94pKnaWzkiOxOnzlAV1arESNbAXmst31I5U2F6PlEkdWLtkquSyqu4ki9XTixM5BNdbKE3bIUknehgB42NQvkS5WyEMexfYqlhyySxqXMPjIEbrbF8c+VkwpRN1bYatoUncXJE/kfgWbmG6XYggwZRZ1cE2dmX9j8iZyf/RtqITrZf9QpsUuwKIMMAAAAASUVORK5CYII=";
    var TAG = 1337;

    // ---- lean remote toolkit (each M() ~ 10-100 ms; cache classes, strings, typed-value buffers) ----
    function isPtr(v) { if (v === null || v === undefined) return false; if (typeof v === "number") return v !== 0; if (typeof v === "string") return v !== "" && v !== "0" && v !== "0x0"; return true; }
    function cls(n) { try { return r_class(String(n)); } catch (e) { return 0; } }
    function M(o, s, a1, a2, a3, a4) { if (!isPtr(o)) return 0; try { return r_msg2_main(o, s, a1 || 0, a2 || 0, a3 || 0, a4 || 0); } catch (e) { return 0; } }
    function say(m) { try { log("[SnowFall] " + m); } catch (e) {} }
    function cnt(a) { var c = parseInt(M(a, "count")); return isFinite(c) ? c : 0; }
    function at(a, i) { return M(a, "objectAtIndex:", i); }
    var _C = {}, _L = {}, _N = {};
    function C(n) { if (!_C[n]) _C[n] = cls(n); return _C[n]; }
    function S(x) { try { return r_nsstr(String(x)); } catch (e) { return 0; } }
    function L(x) { if (!_L[x]) _L[x] = S(x); return _L[x]; }
    var B64C = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    function b64hex(hex) {
        var bytes = [];
        for (var i = 0; i < hex.length; i += 2) bytes.push(parseInt(hex.substr(i, 2), 16));
        var out = "";
        for (var j = 0; j < bytes.length; j += 3) {
            var a = bytes[j], b = j + 1 < bytes.length ? bytes[j + 1] : 0, c = j + 2 < bytes.length ? bytes[j + 2] : 0;
            var n = (a << 16) | (b << 8) | c;
            out += B64C.charAt((n >> 18) & 63) + B64C.charAt((n >> 12) & 63) + (j + 1 < bytes.length ? B64C.charAt((n >> 6) & 63) : "=") + (j + 2 < bytes.length ? B64C.charAt(n & 63) : "=");
        }
        return out;
    }
    function cat(n) { return B64C.charAt(n & 63); }
    function f64le(v) {
        var b = new ArrayBuffer(8), d = new DataView(b);
        d.setFloat64(0, Number(v), true);
        var h = "";
        for (var i = 0; i < 8; i++) h += ("0" + d.getUint8(i).toString(16)).slice(-2);
        return h;
    }
    function f32le(v) {
        var b = new ArrayBuffer(4), d = new DataView(b);
        d.setFloat32(0, Number(v), true);
        var h = "";
        for (var i = 0; i < 4; i++) h += ("0" + d.getUint8(i).toString(16)).slice(-2);
        return h;
    }
    // raw numeric args for r_msg2_main: double -> bits as hex uint64, float -> bits as hex uint32
    function DB(v) { var b = new ArrayBuffer(8), d = new DataView(b); d.setFloat64(0, Number(v), true); var h = ""; for (var i = 7; i >= 0; i--) h += ("0" + d.getUint8(i).toString(16)).slice(-2); return "0x" + h; }
    function FB(v) { var b = new ArrayBuffer(4), d = new DataView(b); d.setFloat32(0, Number(v), true); var h = ""; for (var i = 3; i >= 0; i--) h += ("0" + d.getUint8(i).toString(16)).slice(-2); return "0x" + h; }
    // typed-value pack: one NSData holds every struct; each NSValue is 1 remote call
    var PK = { hex: "", data: 0, base: 0, ready: false };
    function pkOff(hexBytes) { var off = PK.hex.length / 2; PK.hex += hexBytes; return off; }
    function pkD(v) { return pkOff(f64le(v)); }
    function pkF(v) { return pkOff(f32le(v)); }
    function pkCommit() {
        if (PK.ready) return;
        PK.data = M(M(C("NSData"), "alloc"), "initWithBase64EncodedString:options:", S(b64hex(PK.hex)), 0);
        if (isPtr(PK.data)) { PK.base = parseInt(M(PK.data, "bytes"), 16); PK.ready = true; }
    }
    function pkPtr(off) { return "0x" + (PK.base + off).toString(16); }
    function CT(type) { if (!_N[type]) { var t = S(type); _N[type] = t ? M(t, "UTF8String") : 0; } return _N[type]; }
    function valAt(off, type) { pkCommit(); if (!PK.ready) return 0; var ct = CT(type); if (!isPtr(ct)) return 0; return M(C("NSValue"), "valueWithBytes:objCType:", pkPtr(off), ct); }
    var T_RECT = "{CGRect={CGPoint=dd}{CGSize=dd}}", T_PT = "{CGPoint=dd}", T_SZ = "{CGSize=dd}";
    function pkPoint(x, y) { return [pkD(x), pkD(y)]; }
    function pkSize(w, h) { return [pkD(w), pkD(h)]; }
    function pkRect(x, y, w, h) { return [pkD(x), pkD(y), pkD(w), pkD(h)]; }
    function nvRect(o) { return valAt(o[0], T_RECT); }
    function nvPoint(o) { return valAt(o[0], T_PT); }
    function nvSize(o) { return valAt(o[0], T_SZ); }
    function setK(o, k, v) { if (!isPtr(o) || !isPtr(v)) return 0; return M(o, "setValue:forKey:", v, L(k)); }
    function mkView(x, y, w, h) {
        var v = M(M(C("UIView"), "alloc"), "init");
        if (!isPtr(v)) return 0;
        var r = pkRect(x, y, w, h);
        setK(v, "frame", nvRect(r));
        return v;
    }

    say("start");
    var t0 = Date.now();
    var uiapp = M(C("UIApplication"), "sharedApplication");
    if (!isPtr(uiapp)) { say("no uiapp"); return; }
    var wins = M(uiapp, "windows");
    var wn = cnt(wins), homeW = 0;
    var hwCls = C("SBHomeScreenWindow");
    for (var i = 0; i < wn && i < 40; i++) {
        var w = at(wins, i);
        if (isPtr(hwCls) && parseInt(M(w, "isKindOfClass:", hwCls))) { homeW = w; break; }
    }
    if (!isPtr(homeW)) { say("home window not found wn=" + wn); return; }
    var hrv = M(M(homeW, "rootViewController"), "view");
    if (!isPtr(hrv)) { say("no home root view"); return; }
    var old = M(hrv, "viewWithTag:", TAG);
    if (isPtr(old)) { M(old, "removeFromSuperview"); say("old removed"); }
    if (!cfg_enabled) { say("disabled"); return; }

    var presets = {
        snow:      { spr: "dot",    color: "#FFFFFF", mult: 1.0, size: 1.0,  speed: 1.0,  wind: 0.3,  life: 6.0, vel: 42,  spin: 0.9, spinR: 1.5, alphaSpeed: 0.0,   yAcc: 12,  range: 0.12 },
        blizzard:  { spr: "dot",    color: "#FFFFFF", mult: 2.0, size: 0.85, speed: 2.2,  wind: 1.9,  life: 4.0, vel: 120, spin: 2.0, spinR: 2.0, alphaSpeed: 0.0,   yAcc: 30,  range: 0.25 },
        sakura:    { spr: "petal",  color: "#FFB7D5", mult: 0.8, size: 2.2,  speed: 0.6,  wind: 0.8,  life: 7.0, vel: 26,  spin: 1.4, spinR: 2.2, alphaSpeed: 0.0,   yAcc: 6,   range: 0.30 },
        leaves:    { spr: "petal",  color: "#FF8A3D", mult: 0.6, size: 2.4,  speed: 0.75, wind: 1.0,  life: 7.0, vel: 30,  spin: 2.0, spinR: 2.6, alphaSpeed: 0.0,   yAcc: 8,   range: 0.35 },
        rain:      { spr: "streak", color: "#9BD4FF", mult: 1.6, size: 1.0,  speed: 2.5,  wind: 0.15, life: 2.2, vel: 420, spin: 0.0, spinR: 0.0, alphaSpeed: 0.0,   yAcc: 60,  range: 0.03 },
        fireflies: { spr: "ring",   color: "#D8FF7A", mult: 0.5, size: 1.6,  speed: 0.15, wind: 0.1,  life: 8.0, vel: 8,   spin: 0.0, spinR: 0.0, alphaSpeed: -0.11, yAcc: -1,  range: 3.14 },
        ash:       { spr: "dot",    color: "#B9B9B9", mult: 0.7, size: 0.8,  speed: 0.5,  wind: 0.5,  life: 7.0, vel: 20,  spin: 0.6, spinR: 1.0, alphaSpeed: 0.0,   yAcc: 5,   range: 0.30 },
        stardust:  { spr: "ring",   color: "#BFE3FF", mult: 0.6, size: 0.8,  speed: 0.35, wind: 0.15, life: 6.0, vel: 14,  spin: 0.4, spinR: 0.8, alphaSpeed: -0.03, yAcc: 2,   range: 3.14 }
    };
    var P = presets[cfg_preset] || presets.snow;
    var count = Math.round(Math.max(10, Math.min(300, cfg_count * P.mult)));
    var speed = Math.max(0.2, Math.min(3, cfg_speed));
    var sizePt = Math.max(0.5, Math.min(4, cfg_size)) * P.size * 2.2;
    var wind = Math.max(-2, Math.min(2, cfg_wind + P.wind * 0.4));
    var opacity = Math.max(0, Math.min(100, cfg_opacity)) / 100;

    // ---- geometry pack (ALL pkD/pkF before first pkCommit: first NSValue freezes the buffer) ----
    var rHolder = pkRect(0, 0, 430, 932);
    var pEmit = pkPoint(215, -12);
    var sEmit = pkSize(520, 8);
    var sprPx = (P.spr === "streak") ? 28 : (P.spr === "ring") ? 18 : 16;
    var sc = 3 * sizePt / sprPx;
    var cR = parseInt(P.color.substr(1, 2), 16) / 255, cG = parseInt(P.color.substr(3, 2), 16) / 255, cB = parseInt(P.color.substr(5, 2), 16) / 255;

    var holder = M(C("UIView"), "new");
    if (!isPtr(holder)) { say("no holder"); return; }
    setK(holder, "frame", nvRect(rHolder));
    M(holder, "setUserInteractionEnabled:", 0);
    M(holder, "setTag:", TAG);
    M(holder, "setAlpha:", DB(opacity));

    var sprB64 = (P.spr === "petal") ? SPR_PETAL : (P.spr === "streak") ? SPR_STREAK : (P.spr === "ring") ? SPR_RING : SPR_DOT;
    var data = M(M(C("NSData"), "alloc"), "initWithBase64EncodedString:options:", S(sprB64), 0);
    var img = isPtr(data) ? M(C("UIImage"), "imageWithData:", data) : 0;
    var cg = isPtr(img) ? M(img, "CGImage") : 0;
    var ucol = M(C("UIColor"), "colorWithRed:green:blue:alpha:", DB(cR), DB(cG), DB(cB), DB(1));
    var cgCol = isPtr(ucol) ? M(ucol, "CGColor") : 0;
    say("spr=" + isPtr(cg) + " col=" + isPtr(cgCol));

    var em = M(C("CAEmitterLayer"), "layer");
    if (isPtr(em) && isPtr(cg)) {
        M(em, "setEmitterPosition:", nvPoint(pEmit));
        M(em, "setEmitterSize:", nvSize(sEmit));
        M(em, "setEmitterShape:", L("rectangle"));
        M(em, "setEmitterMode:", L("surface"));
        var cell = M(C("CAEmitterCell"), "emitterCell");
        M(cell, "setContents:", cg);
        if (isPtr(cgCol)) M(cell, "setColor:", cgCol);
        M(cell, "setBirthRate:", FB(count / P.life));
        M(cell, "setLifetime:", FB(P.life));
        M(cell, "setLifetimeRange:", FB(P.life * 0.25));
        M(cell, "setVelocity:", DB(P.vel * speed));
        M(cell, "setVelocityRange:", DB(P.vel * speed * 0.35));
        M(cell, "setEmissionLongitude:", DB(1.5708));
        M(cell, "setEmissionRange:", DB(P.range));
        M(cell, "setYAcceleration:", DB(P.yAcc * speed));
        M(cell, "setXAcceleration:", DB(wind * 40));
        M(cell, "setScale:", DB(sc));
        M(cell, "setScaleRange:", DB(sc * 0.45));
        M(cell, "setContentsScale:", DB(3));
        if (P.spin > 0) {
            M(cell, "setSpin:", DB(P.spin * speed));
            M(cell, "setSpinRange:", DB(P.spinR * speed));
        }
        if (P.alphaSpeed !== 0) M(cell, "setAlphaSpeed:", FB(P.alphaSpeed));
        var ca = M(C("NSArray"), "arrayWithObject:", cell);
        M(em, "setEmitterCells:", ca);
        M(M(holder, "layer"), "addSublayer:", em);
    } else say("emitter skipped");

    if (cfg_over) M(hrv, "addSubview:", holder);
    else M(hrv, "insertSubview:atIndex:", holder, 0);
    say("inserted preset=" + cfg_preset + " n=" + count + " dt=" + (Date.now() - t0));
    say("done");
})();
