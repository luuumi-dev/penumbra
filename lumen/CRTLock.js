// CRTLock — эффект выключения кинескопа (Cyanide QuickLoader, iPhone 15 Pro Max, iOS 27.0)
// ЧТО ДЕЛАЕТ: проигрывает одноразовую 350-мс анимацию на весь экран поверх всего (слой в окне
// SystemAperture): вспышка (0–40 мс) → вертикальное сжатие чёрной шторки к центру (40–160 мс) →
// белая линия 2 pt с свечением (160–220 мс) → сжатие в точку (220–290 мс) → затухание (290–350 мс).
// Вся анимация — нативные CAKeyframeAnimation в render server, после завершения оверлей сам
// удаляется через performSelector:afterDelay: (main runloop SpringBoard), JS-таймеры не нужны.
//
// ОГРАНИЧЕНИЯ (зафиксированы честно):
// 1. Событие начала блокировки QuickLoader-скрипту недоступно: нет хука SpringBoard, а JS-таймеры
//    Cyanide умирают при уходе в фон. Поэтому эффект проигрывается как предпросмотр при применении
//    твика (crt_preview=true). Для боевого триггера нужен SpringBoard-твик (logos/MSHook) — вне QuickLoader.
// 2. Реальное сжатие самой картинки экрана требует её снапшота (чужой процесс приложения);
//    здесь кадр закрывается чёрной шторкой, сжимающейся к центру — визуально то же без снапшота.
// 3. Always-On Display: при AOD экран не гаснет, эффект к нему не привязан.
// 4. Шум 10% и строки развёртки в черновике не рисуются (нужен слой-генератор шума); звук выключен.
// 5. Пробуждение (точка → линия → раскрытие) не реализовано: нет события пробуждения.
// 6. RGB-расхождение: R/B копии линии с небольшим смещением по X.
//
// @param: switch | crt_enabled | Включить CRTLock | true
// @param: switch | crt_preview | Предпросмотр при применении | true
// @param: text | crt_preset | Пресет (classic, terminal, cyberpunk, minimal, vintage) | classic
// @param: slider | crt_duration | Длительность, мс | 350 | 150-1000
// @param: slider | crt_line | Ширина линии, pt | 2 | 1-6
// @param: slider | crt_glow | Свечение, % | 60 | 0-100
// @param: switch | crt_rgb_split | Расхождение цветовых каналов | true
// @param: switch | crt_wake | Обратная анимация при пробуждении | false

(function () {
    "use strict";
    var cfg_enabled = (typeof crt_enabled !== "undefined") ? !!crt_enabled : true;
    var cfg_preview = (typeof crt_preview !== "undefined") ? !!crt_preview : true;
    var cfg_preset = (typeof crt_preset !== "undefined") ? String(crt_preset).trim().toLowerCase() : "classic";
    var cfg_duration = (typeof crt_duration !== "undefined") ? Number(crt_duration) : 350;
    var cfg_line = (typeof crt_line !== "undefined") ? Number(crt_line) : 2;
    var cfg_glow = (typeof crt_glow !== "undefined") ? Number(crt_glow) : 60;
    var cfg_rgb = (typeof crt_rgb_split !== "undefined") ? !!crt_rgb_split : true;
    var TAG = 4301;

    function isPtr(v) { if (v === null || v === undefined) return false; if (typeof v === "number") return v !== 0; if (typeof v === "string") return v !== "" && v !== "0" && v !== "0x0"; return true; }
    function cls(n) { try { return r_class(String(n)); } catch (e) { return 0; } }
    function M(o, s, a1, a2, a3, a4) { if (!isPtr(o)) return 0; try { return r_msg2_main(o, s, a1 || 0, a2 || 0, a3 || 0, a4 || 0); } catch (e) { return 0; } }
    function S(x) { try { return r_nsstr(String(x)); } catch (e) { return 0; } }
    function say(m) { try { log("[CRTLock] " + m); } catch (e) {} }
    function cnt(a) { var c = parseInt(M(a, "count")); return isFinite(c) ? c : 0; }
    function at(a, i) { return M(a, "objectAtIndex:", i); }
    function DB(v) { var b = new ArrayBuffer(8), d = new DataView(b); d.setFloat64(0, Number(v), true); var h = ""; for (var i = 7; i >= 0; i--) h += ("0" + d.getUint8(i).toString(16)).slice(-2); return "0x" + h; }
    function FB(v) { var b = new ArrayBuffer(4), d = new DataView(b); d.setFloat32(0, Number(v), true); var h = ""; for (var i = 3; i >= 0; i--) h += ("0" + d.getUint8(i).toString(16)).slice(-2); return "0x" + h; }
    var B64C = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    function b64bytes(hex) {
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
    function nv(type, ds) {
        var hex = "";
        for (var i = 0; i < ds.length; i++) {
            var b = new ArrayBuffer(8), d = new DataView(b);
            d.setFloat64(0, Number(ds[i]), true);
            for (var k = 0; k < 8; k++) hex += ("0" + d.getUint8(k).toString(16)).slice(-2);
        }
        var data = M(M(cls("NSData"), "alloc"), "initWithBase64EncodedString:options:", S(b64bytes(hex)), 0);
        if (!isPtr(data)) return 0;
        var ptr = M(data, "bytes");
        if (!isPtr(ptr)) return 0;
        var ct = M(S(type), "UTF8String");
        if (!isPtr(ct)) return 0;
        return M(cls("NSValue"), "valueWithBytes:objCType:", ptr, ct);
    }
    function rectV(x, y, w, h) { return nv("{CGRect={CGPoint=dd}{CGSize=dd}}", [x, y, w, h]); }
    function setK(o, k, v) { if (!isPtr(o) || !isPtr(v)) return 0; return M(o, "setValue:forKey:", v, S(k)); }
    function hexColor(hex, a) {
        var h = String(hex || "").replace("#", "");
        if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
        if (!/^[0-9a-fA-F]{6}$/.test(h)) return 0;
        return M(cls("UIColor"), "colorWithRed:green:blue:alpha:",
            DB(parseInt(h.substr(0, 2), 16) / 255), DB(parseInt(h.substr(2, 2), 16) / 255), DB(parseInt(h.substr(4, 2), 16) / 255), DB(a === undefined ? 1 : a));
    }
    function mkView(x, y, w, h) {
        var v = M(M(cls("UIView"), "alloc"), "init");
        if (!isPtr(v)) return 0;
        setK(v, "frame", rectV(x, y, w, h));
        M(v, "setUserInteractionEnabled:", 0);
        return v;
    }
    function numArr(xs) {
        var a = M(cls("NSMutableArray"), "array");
        for (var i = 0; i < xs.length; i++) {
            var n = M(cls("NSNumber"), "numberWithDouble:", DB(xs[i]));
            if (isPtr(n)) M(a, "addObject:", n);
        }
        return a;
    }
    function keyAnim(path, values, keyTimes, duration) {
        var a = M(cls("CAKeyframeAnimation"), "animationWithKeyPath:", S(path));
        if (!isPtr(a)) return 0;
        if (keyTimes) M(a, "setKeyTimes:", numArr(keyTimes));
        if (typeof values[0] === "number") {
            M(a, "setValues:", numArr(values));
        } else {
            var va = M(cls("NSMutableArray"), "array");
            for (var i = 0; i < values.length; i++) if (isPtr(values[i])) M(va, "addObject:", values[i]);
            M(a, "setValues:", va);
        }
        M(a, "setDuration:", DB(duration));
        M(a, "setBeginTime:", DB(0));
        M(a, "setFillMode:", S("forwards"));
        M(a, "setRemovedOnCompletion:", 0);
        return a;
    }

    var presets = {
        classic:   { line: "#FFFFFF", flash: "#FFFFFF", glow: 1.0, shutter: "#000000" },
        terminal:  { line: "#39FF14", flash: "#39FF14", glow: 1.0, shutter: "#001100" },
        cyberpunk: { line: "#00F0FF", flash: "#FF0055", glow: 1.0, shutter: "#05000A" },
        minimal:   { line: "#FFFFFF", flash: "#FFFFFF", glow: 0.0, shutter: "#000000" },
        vintage:   { line: "#FFE9B0", flash: "#FFE9B0", glow: 0.7, shutter: "#0A0700" }
    };
    var P = presets[cfg_preset] || presets.classic;

    say("start preset=" + cfg_preset);
    var uiapp = M(cls("UIApplication"), "sharedApplication");
    if (!isPtr(uiapp)) { say("no UIApplication"); return; }

    // окно SystemAperture — выше окон приложений; фолбэк — первое окно с максимальным windowLevel
    var arr = M(M(uiapp, "connectedScenes"), "allObjects");
    var n = cnt(arr), ctl = 0;
    for (var i = 0; i < n && i < 6; i++) {
        var sc = at(arr, i);
        if (isPtr(sc) && r_responds(sc, "systemApertureController")) {
            var c = M(sc, "systemApertureController");
            if (isPtr(c)) { ctl = c; break; }
        }
    }
    var ov = 0;
    var rv = isPtr(ctl) ? M(M(M(ctl, "window"), "rootViewController"), "view") : 0;
    if (!isPtr(rv)) { say("aperture root view not found"); return; }

    var prev = M(rv, "viewWithTag:", TAG);
    if (isPtr(prev)) M(prev, "removeFromSuperview");

    if (!cfg_enabled) { say("disabled"); return; }
    if (!cfg_preview) { say("preview off: боевой триггер блокировки в QuickLoader недоступен"); return; }

    var W = 430, H = 932;
    var dur = Math.max(150, Math.min(1000, cfg_duration)) / 1000;
    var linePt = Math.max(1, Math.min(6, cfg_line));
    var glow = Math.max(0, Math.min(100, cfg_glow)) / 100 * P.glow;

    ov = mkView(0, 0, W, H);
    if (!isPtr(ov)) { say("no overlay"); return; }
    M(ov, "setTag:", TAG);
    M(ov, "setBackgroundColor:", 0);
    M(ov, "setClipsToBounds:", 1);
    var ovLayer = M(ov, "layer");

    // 1. вспышка (0–40 мс)
    var flash = mkView(0, 0, W, H);
    M(flash, "setBackgroundColor:", hexColor(P.flash, 0.22));
    M(flash, "setAlpha:", DB(0));
    var fl = M(flash, "layer");
    var fa = keyAnim("opacity", [0, 1, 0, 0], [0, 0.06, 0.114, 1], dur);
    M(fl, "addAnimation:forKey:", fa, S("crtFlash"));
    M(ov, "addSubview:", flash);

    // 2. чёрная шторка, сжимающаяся по вертикали к центру (40–160 мс): масштаб слоя по Y
    var shutter = mkView(0, 0, W, H);
    M(shutter, "setBackgroundColor:", hexColor(P.shutter, 1));
    var shl = M(shutter, "layer");
    M(shl, "setAnchorPoint:", nv("{CGPoint=dd}", [0.5, 0.5]));
    M(shl, "setPosition:", nv("{CGPoint=dd}", [W / 2, H / 2]));
    M(shutter, "setFrame:", rectV(0, 0, W, H));
    var sa = keyAnim("transform.scale.y", [1, 1, linePt / H, linePt / H], [0, 0.114, 0.457, 1], dur);
    M(shl, "addAnimation:forKey:", sa, S("crtShutter"));
    M(ov, "addSubview:", shutter);

    // 3. белая линия + свечение: появляется к 160 мс, сжимается в точку (220–290), гаснет (290–350)
    var line = mkView(0, 0, W, linePt * 3);
    var lineColor = hexColor(P.line, 1);
    M(line, "setBackgroundColor:", lineColor);
    M(line, "setAlpha:", DB(0));
    setK(line, "center", nv("{CGPoint=dd}", [W / 2, H / 2]));
    var ll = M(line, "layer");
    M(ll, "setCornerRadius:", DB(linePt * 1.5));
    if (glow > 0) {
        M(ll, "setShadowColor:", M(lineColor, "CGColor"));
        M(ll, "setShadowOpacity:", FB(glow));
        M(ll, "setShadowRadius:", DB(12 * glow + 2));
        M(ll, "setShadowOffset:", nv("{CGSize=dd}", [0, 0]));
    }
    M(ll, "setMasksToBounds:", 0);
    var la = keyAnim("transform.scale.x", [1, 1, 0.02, 0.02], [0, 0.629, 0.829, 1], dur);
    M(ll, "addAnimation:forKey:", la, S("crtLineScale"));
    var lo = keyAnim("opacity", [0, 0, 1, 1, 0], [0, 0.30, 0.457, 0.829, 1], dur);
    M(ll, "addAnimation:forKey:", lo, S("crtLineAlpha"));
    M(ov, "addSubview:", line);

    // 4. RGB-расхождение: две копии линии, смещённые по X и тонированные
    if (cfg_rgb) {
        var offs = [-3, 3], cols = ["#FF0040", "#00C8FF"];
        for (var k = 0; k < 2; k++) {
            var cl = mkView(0, 0, W, linePt);
            M(cl, "setBackgroundColor:", hexColor(cols[k], 1));
            M(cl, "setAlpha:", DB(0));
            setK(cl, "center", nv("{CGPoint=dd}", [W / 2 + offs[k], H / 2]));
            var cll = M(cl, "layer");
            M(cll, "setShadowColor:", M(hexColor(cols[k], 1), "CGColor"));
            M(cll, "setShadowOpacity:", FB(0.8));
            M(cll, "setShadowRadius:", DB(8));
            M(cll, "setShadowOffset:", nv("{CGSize=dd}", [0, 0]));
            var ca1 = keyAnim("transform.scale.x", [1, 1, 0.02, 0.02], [0, 0.629, 0.829, 1], dur);
            M(cll, "addAnimation:forKey:", ca1, S("crtChScale"));
            var ca2 = keyAnim("opacity", [0, 0, 0.75, 0.75, 0], [0, 0.30, 0.457, 0.829, 1], dur);
            M(cll, "addAnimation:forKey:", ca2, S("crtChAlpha"));
            M(ov, "addSubview:", cl);
            M(cl, "release");
        }
    }

    M(rv, "addSubview:", ov);
    say("overlay added tag=" + TAG + " dur=" + Math.round(dur * 1000) + " line=" + linePt + " glow=" + glow.toFixed(2) + " rgb=" + (cfg_rgb ? 1 : 0));

    // самоликвидация после анимации: main runloop SpringBoard, JS не участвует
    var sel = 0;
    try { sel = r_sel("removeFromSuperview"); } catch (e) {}
    if (isPtr(sel)) M(ov, "performSelector:withObject:afterDelay:", sel, 0, DB(dur + 0.35));
    say("done remove scheduled in " + (dur + 0.35).toFixed(2) + "s");
    M(flash, "release");
    M(shutter, "release");
    M(line, "release");
    M(ov, "release");
})();
