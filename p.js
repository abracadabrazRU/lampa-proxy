(function () {
    'use strict';

    if (window.plugin_tmdb_proxy_fast_ready) return;
    window.plugin_tmdb_proxy_fast_ready = true;

    var Account = Lampa.Account;
    var Manifest = Lampa.Manifest;
    var Storage = Lampa.Storage;
    var Utils = Lampa.Utils;
    var TMDB = Lampa.TMDB;
    var Settings = Lampa.Settings;
    var Arrays = Lampa.Arrays;

    function ImageMirror() {
      var stat = {};
      var mirrors = [
        'imagetmdb.com/',
        'nl.imagetmdb.com/',
        'de.imagetmdb.com/',
        'pl.imagetmdb.com/',
        'tmdbimg.bylampa.online/'
      ];
      
      if (Account && typeof Account.hasPremium === 'function' && Account.hasPremium()) {
        Arrays.insert(mirrors, 0, 'imagetmdb.' + Manifest.cub_domain + '/');
      }

      mirrors.forEach(function (mirror) {
        stat[mirror] = {
          errors: [],
          banned: false,
          banTime: 0
        };
      });

      this.current = function () {
        var now = Date.now();
        // Снимаем бан через 2 минуты (120000 мс), если сервер ожил
        mirrors.forEach(function (mirror) {
          if (stat[mirror].banned && now - stat[mirror].banTime > 120000) {
            stat[mirror].banned = false;
            stat[mirror].errors = [];
          }
        });

        var free = mirrors.filter(function (mirror) {
          return !stat[mirror].banned;
        });

        var last = Storage.get('tmdb_img_mirror', '');

        if (free.indexOf(last) > -1) {
          return last;
        } else if (free.length) {
          Storage.set('tmdb_img_mirror', free[0]);
          return free[0];
        }

        // Если забанены вообще все — сбрасываем статус и начинаем заново
        mirrors.forEach(function (m) { stat[m].banned = false; });
        return mirrors[0];
      };

      this.broken = function (url) {
        mirrors.forEach(function (mirror) {
          if (url && url.indexOf('://' + mirror) !== -1) {
            var now = Date.now();
            var s = stat[mirror];
            s.errors.push(now);
            s.errors = s.errors.filter(function (t) {
              return now - t < 10000;
            });

            // Уменьшили порог до 3 ошибок вместо 20 для быстрого переключения
            if (s.errors.length >= 2) {
              Storage.set('tmdb_img_mirror', '');
              s.banned = true;
              s.banTime = now;
              s.errors = [];
              console.warn('TMDB-Proxy', 'mirror', mirror, 'banned for 2 min');
            }
          }
        });
      };
    }

    function init() {
      var tmdb_proxy = {
        name: 'TMDB Proxy Fast',
        version: '1.0.0',
        description: 'Ускоренное проксирование постеров и API сайта TMDB',
        path_api: 'apitmdb.' + Manifest.cub_domain + '/3/',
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
          console.warn('TMDB-Proxy', 'Switched to backup API for 2 min');
        }
      };

      Settings.listener.follow('open', function (e) {
        if (e.name == 'tmdb') {
          e.body.find('[data-parent="proxy"]').remove();
        }
      });

    }

    if (Lampa.Manifest && Array.isArray(Lampa.Manifest.plugins)) {
      Lampa.Manifest.plugins = Lampa.Manifest.plugins.filter(function (p) { return !(p && p.name === 'TMDB Proxy Fast'); });
      Lampa.Manifest.plugins.push({ type: 'other', version: '1.0.0', name: 'TMDB Proxy Fast', description: 'Ускоренное проксирование постеров и API TMDB', component: 'tmdb' });
    }
    if (window.appready) init();
    else if (Lampa.Listener && typeof Lampa.Listener.follow === 'function') Lampa.Listener.follow('app', function (e) { if (e.type === 'ready') init(); });
    else init();
})();
