/* Planting Intelligence · the four device modes. One definition for the Tool, the Example and About.

   Loaded as a plain script at the top of <head>, before any stylesheet paints, so the first frame is already laid out for the
   device. It writes two attributes on <html> and keeps them current while the window turns or is resized:

     data-dev    phone-p    a phone held upright           (portrait, narrower than 700 px)
                 phone-l    a phone turned sideways        (landscape, shorter than 520 px and narrower than 1000 px)
                 tablet-p   an iPad held upright           (portrait, 700 to 1099 px wide)
                 tablet-l   an iPad turned sideways        (landscape with touch up to 1400 px, or any landscape below 1000 px)
                 desktop    everything else, and every window with a mouse or trackpad at any size: the layout as designed, unchanged
     data-touch  "1" when the main pointer is a finger or a pencil (pointer: coarse); absent with a mouse or trackpad
     data-pen    "1" once an Apple Pencil (pointerType "pen") has touched the page: from then on a finger moves the view
                 and the pencil draws, as in a drawing app. Set by the first pen event, never cleared in the visit.

   The mode is read from the window's own size, so a page in a frame of a given size takes that frame's mode. A frame that
   is named "pi-touch" (the device review page) is treated as touch whatever the mouse is.

   Code reads window.PIDevice: { dev, touch, pen, phone, tablet, portrait, on(fn) }. on(fn) is called with the new state
   whenever dev or touch changes (not on every resize). Layout belongs in CSS: assets/device.css holds the shared tokens. */
(function () {
  var html = document.documentElement, fns = [], coarse = window.matchMedia ? matchMedia('(pointer: coarse)') : null;
  var forced = /^pi-touch/.test(window.name || '');
  var S = { dev: '', touch: false, pen: false, phone: false, tablet: false, portrait: false, on: function (fn) { fns.push(fn); } };
  function kind(w, h, touch) {
    if (!touch) return 'desktop';   // a mouse or a trackpad: the desktop layout at any window size, as it was
    var land = w > h;
    if (!land && w < 700) return 'phone-p';
    if (land && h < 520 && w < 1000) return 'phone-l';
    if (!land && w < 1100) return 'tablet-p';
    if (land && (w < 1000 || (touch && w <= 1400))) return 'tablet-l';
    return 'desktop';
  }
  function read() {
    var w = window.innerWidth || html.clientWidth, h = window.innerHeight || html.clientHeight;
    var touch = forced || !!(coarse && coarse.matches), dev = kind(w, h, touch), changed = dev !== S.dev || touch !== S.touch;
    S.dev = dev; S.touch = touch; S.phone = dev.slice(0, 5) === 'phone'; S.tablet = dev.slice(0, 6) === 'tablet'; S.portrait = h >= w;
    if (html.getAttribute('data-dev') !== dev) html.setAttribute('data-dev', dev);
    if (touch) html.setAttribute('data-touch', '1'); else html.removeAttribute('data-touch');
    if (changed) for (var i = 0; i < fns.length; i++) try { fns[i](S); } catch (e) { /* a listener's own fault */ }
  }
  read();
  window.addEventListener('resize', read);
  window.addEventListener('orientationchange', function () { setTimeout(read, 60); });
  if (coarse && coarse.addEventListener) coarse.addEventListener('change', read);
  // the pencil: the first pen contact marks the visit, so a finger then navigates and the pencil draws
  window.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'pen' && !S.pen) { S.pen = true; html.setAttribute('data-pen', '1'); for (var i = 0; i < fns.length; i++) try { fns[i](S); } catch (x) { /* ignore */ } }
  }, true);
  window.PIDevice = S;
})();
