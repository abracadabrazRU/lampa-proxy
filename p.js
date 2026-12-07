(function () {
    'use strict';

    if (window.plugin_tmdb_proxy_fast_ready) return;
    window.plugin_tmdb_proxy_fast_ready = true;

    function isRu() {
      try { return String((Lampa.Storage && Lampa.Storage.get('language', 'ru')) || 'ru').toLowerCase() === 'ru'; } catch (e) { return true; }
    }

    function ImageMirror() {
      var Account = Lampa.Account;
      var Manifest = Lampa.Manifest || {};
      var Storage = Lampa.Storage;
      var Arrays = Lampa.Arrays;
      var stat = {};
      var mirrors = ['imagetmdb.com/', 'nl.imagetmdb.com/', 'de.imagetmdb.com/', 'pl.imagetmdb.com/', 'tmdbimg.bylampa.'+'online/'];

      if (Account && typeof Account.hasPremium === 'function' && Account.hasPremium() && Manifest.cub_domain) {
        Arrays.insert(mirrors, 0, 'imagetmdb.' + Manifest.cub_domain + '/');
      }

      mirrors.forEach(function (mirror) {
        stat[mirror] = { errors: [], banned: false, banTime: 0 };
      });

      this.resetAll = function () {
        mirrors.forEach(function (m) { stat[m].banned = false; stat[m].errors = []; });
        Storage.set('tmdb_img_mirror', mirrors[0]);
        return mirrors[0];
      };

      this.current = function () {
        var now = Date.now();
        mirrors.forEach(function (mirror) {
          if (stat[mirror].banned && now - stat[mirror].banTime > 120000) {
            stat[mirror].banned = false;
            stat[mirror].errors = [];
          }
        });
        var free = mirrors.filter(function (mirror) { return !stat[mirror].banned; });
        var last = Storage.get('tmdb_img_mirror', '');
        if (free.indexOf(last) > -1) return last;
        if (free.length) {
          Storage.set('tmdb_img_mirror', free[0]);
          return free[0];
        }
        return this.resetAll();
      };

      this.broken = function (url) {
        mirrors.forEach(function (mirror) {
          if (url && url.indexOf('://' + mirror) !== -1) {
            var now = Date.now();
            var s = stat[mirror];
            s.errors.push(now);
            s.errors = s.errors.filter(function (t) { return now - t < 10000; });
            if (s.errors.length >= 2) {
              Storage.set('tmdb_img_mirror', '');
              s.banned = true;
              s.banTime = now;
              s.errors = [];
            }
          }
        });
      };
    }

    function init() {
      var Manifest = Lampa.Manifest || { cub_domain: 'cub.rip' };
      var Storage = Lampa.Storage;
      var Utils = Lampa.Utils;
      var TMDB = Lampa.TMDB;
      var Settings = Lampa.Settings;

      var tmdb_proxy = {
        name: 'TMDB Proxy Fast',
        version: '1.1.0',
        description: isRu() ? 'Ускоренное проксирование постеров и API TMDB' : 'Fast TMDB posters and API proxy',
        path_api: 'apitmdb.' + (Manifest.cub_domain || 'cub.rip') + '/3/',
        path_api_backup: 'tmdbapi.bylampa.online/3/'
      };

      var IMG = new ImageMirror();
      var backupUntil = 0;

      function filter(u) {
        var s = u.slice(0, 8);
        var e = u.slice(8).replace(/\/+/g, '/');
        return s + e;
      }

      function getEmail() {
        var acc = Storage.get('account', '{}');
        if (typeof acc === 'string') { try { acc = JSON.parse(acc); } catch (e) { acc = {}; } }
        return (acc && acc.email) ? acc.email : '';
      }

      if (TMDB) {
        TMDB.image = function (url) {
          var base = Utils.protocol() + 'image.tmdb.org/' + url;
          var target = Storage.field('proxy_tmdb') ? Utils.protocol() + IMG.current() + url : base;
          return Utils.addUrlComponent(filter(target), 'email=' + encodeURIComponent(getEmail()));
        };

        TMDB.api = function (url) {
          var base = Utils.protocol() + 'api.themoviedb.org/3/' + url;
          var apiDomain = (Date.now() < backupUntil) ? tmdb_proxy.path_api_backup : tmdb_proxy.path_api;
          var target = Storage.field('proxy_tmdb') ? Utils.protocol() + apiDomain + url : base;
          return Utils.addUrlComponent(filter(target), 'email=' + encodeURIComponent(getEmail()));
        };

        TMDB.broken = function (url) {
          IMG.broken(url);
          if (url && url.indexOf(tmdb_proxy.path_api) !== -1) {
            backupUntil = Date.now() + 120000;
          }
        };
      }

      if (Settings && Settings.listener) {
        Settings.listener.follow('open', function (e) {
          if (e.name == 'tmdb') e.body.find('[data-parent="proxy"]').remove();
        });
      }

      if (Lampa.SettingsApi) {
        Lampa.SettingsApi.addComponent({
          component: 'tmdb_proxy_fast',
          icon: '<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
          name: 'TMDB Proxy Fast'
        });
        Lampa.SettingsApi.addParam({
          component: 'tmdb_proxy_fast',
          param: { type: 'button' },
          field: {
            name: isRu() ? 'Сбросить блокировку зеркал и обновить сервер' : 'Reset mirror bans and refresh server',
            description: isRu() ? 'Активное зеркало: ' + IMG.current() : 'Active mirror: ' + IMG.current()
          },
          onChange: function () {
            backupUntil = 0;
            var cur = IMG.resetAll();
            if (Lampa.Noty && Lampa.Noty.show) Lampa.Noty.show((isRu() ? 'Зеркало сброшено: ' : 'Mirror reset: ') + cur);
          }
        });
      }

      if (Lampa.Manifest && Array.isArray(Lampa.Manifest.plugins)) {
        Lampa.Manifest.plugins = Lampa.Manifest.plugins.filter(function (p) { return !(p && p.component === 'tmdb_proxy_fast'); });
        Lampa.Manifest.plugins.push({ type: 'other', version: '1.1.0', name: 'TMDB Proxy Fast', description: tmdb_proxy.description, component: 'tmdb_proxy_fast' });
      }
    }

    if (window.appready) init();
    else if (Lampa.Listener && typeof Lampa.Listener.follow === 'function') Lampa.Listener.follow('app', function (e) { if (e.type === 'ready') init(); });
    else init();
})();
