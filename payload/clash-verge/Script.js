// Global Extended Script for Clash Verge Rev
// 核心原则：彻底移除所有自动测速/故障转移/负载均衡分组，100% 由你手动掌控节点，绝不在背后偷偷切区。
// 1. Claude / Anthropic 及相关风控辅助域名强制仅走日本节点（纯手动固定节点，无日本节点直接 REJECT）。
// 2. 自动识别并彻底删除任意订阅中的所有自动分组（url-test / fallback / load-balance），
//    从剩余手动分组的节点列表中剔除对它们的引用（若手动组原本只引用自动组则自动展开其中真实节点防空组），
//    并将所有指向自动组的规则统一收拢回主手动选择组（如 Proxies / 节点选择）。

function main(config, profileName) {
  if (!config || typeof config !== 'object') return config;

  var proxies = Array.isArray(config.proxies) ? config.proxies : [];
  var jpInclude = /(日本|东京|大阪|埼玉|🇯🇵|\b(?:JP|NRT|HND|TYO|KIX|OSA)\b|Japan|Tokyo|Osaka|Saitama)/i;
  var jpExclude = /(勿选|流量|剩余|到期|用量|套餐|官网|重置|过期|说明|通知|维护|失联|香港|新加坡|美国|台湾|英国|韩国|🇭🇰|🇸🇬|🇺🇸|🇹🇼|🇬🇧|🇰🇷|📊|ℹ️|📢)/i;
  var infoNodeExclude = /(勿选|流量|剩余|到期|用量|套餐|官网|重置|过期|说明|通知|维护|失联|📊|ℹ️|📢)/i;

  var jpNames = [];
  var allRealNames = [];
  for (var i = 0; i < proxies.length; i++) {
    var p = proxies[i];
    if (!p || typeof p.name !== 'string') continue;
    if (!p.server || !p.port) continue;
    if (!infoNodeExclude.test(p.name) && allRealNames.indexOf(p.name) === -1) {
      allRealNames.push(p.name);
    }
    if (jpInclude.test(p.name) && !jpExclude.test(p.name)) {
      if (jpNames.indexOf(p.name) === -1) jpNames.push(p.name);
    }
  }

  var GROUP_SELECT = '🇯🇵 Claude-JP-Only';
  var LEGACY_AUTO = '🇯🇵 Claude-JP-Auto';
  var target = jpNames.length > 0 ? GROUP_SELECT : 'REJECT';

  var groups = Array.isArray(config['proxy-groups']) ? config['proxy-groups'] : [];

  // 第一遍扫描：识别所有自动分组（url-test / fallback / load-balance）与主手动选择组
  var mainSelectName = '';
  var mainSelectHint = /^(?:.*?(?:Proxies|Proxy|节点选择|手动选择|全局选择|代理选择|默认代理).*)$/i;
  var infoGroupHint = /(用量|流量|剩余|到期|套餐|官网|勿选|📊|ℹ️|📢)/i;
  var autoGroupNames = {};
  var autoGroupMap = {};
  autoGroupNames[LEGACY_AUTO] = true;

  for (var gi = 0; gi < groups.length; gi++) {
    var cur = groups[gi];
    if (!cur || typeof cur.name !== 'string') continue;
    if (cur.name === GROUP_SELECT || cur.name === LEGACY_AUTO) continue;
    if (cur.type === 'url-test' || cur.type === 'fallback' || cur.type === 'load-balance') {
      autoGroupNames[cur.name] = true;
      autoGroupMap[cur.name] = cur;
    } else if (cur.type === 'select' && !infoGroupHint.test(cur.name)) {
      if (!mainSelectName || (mainSelectHint.test(cur.name) && !mainSelectHint.test(mainSelectName))) {
        mainSelectName = cur.name;
      }
    }
  }

  // 递归展开被删除自动组里的真实节点（仅用于避免某些第三方机场的手动组删完自动组后变空）
  function collectConcreteFromAuto(groupName, visited, out) {
    if (visited[groupName]) return;
    visited[groupName] = true;
    var ag = autoGroupMap[groupName];
    if (!ag || !Array.isArray(ag.proxies)) return;
    for (var k = 0; k < ag.proxies.length; k++) {
      var item = ag.proxies[k];
      if (typeof item !== 'string') continue;
      if (autoGroupNames[item]) {
        collectConcreteFromAuto(item, visited, out);
      } else if (out.indexOf(item) === -1) {
        out.push(item);
      }
    }
  }

  // 第二遍构建：彻底删除所有自动分组，并清理剩余手动分组内对自动分组的引用
  var cleanGroups = [];
  for (var g = 0; g < groups.length; g++) {
    var grp = groups[g];
    if (!grp || typeof grp.name !== 'string') continue;
    if (grp.name === GROUP_SELECT || autoGroupNames[grp.name]) continue;

    if (Array.isArray(grp.proxies)) {
      var existingNonAuto = {};
      for (var pe = 0; pe < grp.proxies.length; pe++) {
        var en = grp.proxies[pe];
        if (typeof en === 'string' && !autoGroupNames[en]) {
          existingNonAuto[en] = true;
        }
      }
      var kept = [];
      for (var pi = 0; pi < grp.proxies.length; pi++) {
        var pname = grp.proxies[pi];
        if (typeof pname !== 'string') continue;
        if (autoGroupNames[pname]) {
          // 若自动组里包含当前手动组未直接列出的真实节点（例如第三方机场主组只列自动组），在原位展开防空组且避免 DIRECT 排第一
          var expanded = [];
          collectConcreteFromAuto(pname, {}, expanded);
          for (var ei = 0; ei < expanded.length; ei++) {
            var ep = expanded[ei];
            if (!existingNonAuto[ep] && kept.indexOf(ep) === -1) {
              kept.push(ep);
            }
          }
        } else if (kept.indexOf(pname) === -1) {
          kept.push(pname);
        }
      }
      if (kept.length === 0 && !grp.use && !grp['include-all']) {
        kept = allRealNames.length > 0 ? allRealNames.concat(['REJECT']) : ['REJECT'];
      }
      grp.proxies = kept;
    }

    cleanGroups.push(grp);
  }

  // 若某个订阅本身完全没有手动选择组（全都是自动组），自动补一个纯手动 Proxies 组承接规则
  if (!mainSelectName && allRealNames.length > 0) {
    mainSelectName = 'Proxies';
    cleanGroups.unshift({
      name: mainSelectName,
      type: 'select',
      proxies: allRealNames.concat(['DIRECT']),
    });
  }

  // 置顶纯手动固定日本节点组（零自动跳 IP），仅含真实日本节点 + REJECT
  cleanGroups.unshift({
    name: GROUP_SELECT,
    type: 'select',
    proxies: jpNames.length > 0 ? jpNames.concat(['REJECT']) : ['REJECT'],
  });
  config['proxy-groups'] = cleanGroups;

  var claudeRules = [
    // 本地回环（如 CC Switch 127.0.0.1:15721）始终直连，不被进程规则拦截
    'IP-CIDR,127.0.0.0/8,DIRECT,no-resolve',
    'IP-CIDR6,::1/128,DIRECT,no-resolve',
    // 1) Claude / Anthropic 主域名与子域（含 platform.claude.com / api.anthropic.com / console / cdn / mcp）
    'DOMAIN-SUFFIX,claude.ai,' + target,
    'DOMAIN-SUFFIX,claude.com,' + target,
    'DOMAIN-SUFFIX,claude.app,' + target,
    'DOMAIN-SUFFIX,claude.gg,' + target,
    'DOMAIN-SUFFIX,clau.de,' + target,
    'DOMAIN-SUFFIX,claudeusercontent.com,' + target,
    'DOMAIN-SUFFIX,claudemcpcontent.com,' + target,
    'DOMAIN-SUFFIX,anthropic.com,' + target,
    'DOMAIN-SUFFIX,servd-anthropic-website.b-cdn.net,' + target,
    'GEOSITE,anthropic,' + target,
    'DOMAIN-KEYWORD,anthropic,' + target,
    'DOMAIN-KEYWORD,claude,' + target,
    // 2) 冷门辅助与风控域名：防 Cloudflare 校验 / Sift 反欺诈 / Statsig / Datadog US5 / Sentry / Intercom / Stripe / FCM 出现 IP 错配
    'DOMAIN-SUFFIX,siftscience.com,' + target,
    'DOMAIN-SUFFIX,sift.com,' + target,
    'DOMAIN-SUFFIX,us5.datadoghq.com,' + target,
    'DOMAIN-SUFFIX,us.sentry.io,' + target,
    'DOMAIN-SUFFIX,statsigapi.net,' + target,
    'DOMAIN,challenges.cloudflare.com,' + target,
    'DOMAIN-SUFFIX,usefathom.com,' + target,
    'DOMAIN-SUFFIX,intercom.io,' + target,
    'DOMAIN-SUFFIX,intercomcdn.com,' + target,
    'DOMAIN-SUFFIX,stripe.com,' + target,
    'DOMAIN-SUFFIX,stripe.network,' + target,
    'DOMAIN,fcmtoken.googleapis.com,' + target,
    'IP-CIDR,34.8.0.0/16,' + target + ',no-resolve',
    // 3) Claude Code 原生进程的所有外联兜底走同一日本出口（排除上方 127.0.0.1）
    'PROCESS-NAME,claude,' + target,
  ];

  var rules = Array.isArray(config.rules) ? config.rules : [];
  var fallbackTarget = mainSelectName || 'REJECT';
  var rewritten = [];
  for (var ri = 0; ri < rules.length; ri++) {
    var r = rules[ri];
    if (typeof r === 'string') {
      var parts = r.split(',');
      var last = parts[parts.length - 1];
      if (parts.length >= 2 && autoGroupNames[last]) {
        parts[parts.length - 1] = fallbackTarget;
        r = parts.join(',');
      } else if (parts.length >= 3 && last === 'no-resolve' && autoGroupNames[parts[parts.length - 2]]) {
        parts[parts.length - 2] = fallbackTarget;
        r = parts.join(',');
      }
    }
    rewritten.push(r);
  }
  config.rules = claudeRules.concat(rewritten);

  return config;
}
