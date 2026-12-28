// Global Extended Script for Clash Verge Rev
// 核心原则：所有出口完全受你手动掌控，绝不在背后偷偷走自动测速串区。
// 1. Claude / Anthropic 及相关风控辅助域名强制仅走日本节点（默认固定单个日本节点，无日本节点直接 REJECT）。
// 2. 任意机场订阅里绕过主手动分组、直接指向 url-test / fallback / load-balance 自动组的规则，
//    全部自动改回主手动选择组（如 Proxies / 节点选择），杜绝后台静默切到香港/其他地区。

function main(config, profileName) {
  if (!config || typeof config !== 'object') return config;

  var proxies = Array.isArray(config.proxies) ? config.proxies : [];
  var jpInclude = /(日本|东京|大阪|🇯🇵|\bJP\b|Japan|Tokyo|Osaka)/i;
  var jpExclude = /(勿选|流量|剩余|到期|用量|套餐|官网|重置|过期|说明|通知|维护|失联|香港|新加坡|美国|台湾|英国|韩国|🇭🇰|🇸🇬|🇺🇸|🇹🇼|🇬🇧|🇰🇷|📊|ℹ️|📢)/i;

  var jpNames = [];
  for (var i = 0; i < proxies.length; i++) {
    var p = proxies[i];
    if (!p || typeof p.name !== 'string') continue;
    if (!p.server || !p.port) continue;
    if (jpInclude.test(p.name) && !jpExclude.test(p.name)) {
      if (jpNames.indexOf(p.name) === -1) jpNames.push(p.name);
    }
  }

  var GROUP_SELECT = '🇯🇵 Claude-JP-Only';
  var GROUP_AUTO = '🇯🇵 Claude-JP-Auto';
  var target = jpNames.length > 0 ? GROUP_SELECT : 'REJECT';

  var groups = Array.isArray(config['proxy-groups']) ? config['proxy-groups'] : [];
  var cleanGroups = [];
  for (var g = 0; g < groups.length; g++) {
    var grp = groups[g];
    if (!grp || grp.name === GROUP_SELECT || grp.name === GROUP_AUTO) continue;
    cleanGroups.push(grp);
  }

  // 识别该订阅的主手动总分组（适配任意机场命名：Proxies / 节点选择 / Proxy / 代理等）
  // 以及所有会「背后自动切节点」的自动分组（url-test / fallback / load-balance）
  var mainSelectName = '';
  var mainSelectHint = /^(?:.*?(?:Proxies|Proxy|节点选择|手动选择|全局选择|代理选择|默认代理).*)$/i;
  var infoGroupHint = /(用量|流量|剩余|到期|套餐|官网|勿选|📊|ℹ️|📢)/i;
  var autoGroupNames = {};
  for (var gi = 0; gi < cleanGroups.length; gi++) {
    var cur = cleanGroups[gi];
    if (!cur || typeof cur.name !== 'string') continue;
    if (cur.type === 'url-test' || cur.type === 'fallback' || cur.type === 'load-balance') {
      autoGroupNames[cur.name] = true;
    } else if (cur.type === 'select' && !infoGroupHint.test(cur.name)) {
      if (!mainSelectName || (mainSelectHint.test(cur.name) && !mainSelectHint.test(mainSelectName))) {
        mainSelectName = cur.name;
      }
    }
  }

  if (jpNames.length > 0) {
    cleanGroups.unshift(
      {
        name: GROUP_SELECT,
        type: 'select',
        // 默认固定单个日本节点（不背着你乱跳 IP），想自动容灾再手动点 🇯🇵 Claude-JP-Auto
        proxies: jpNames.concat([GROUP_AUTO, 'REJECT']),
      },
      {
        name: GROUP_AUTO,
        type: 'fallback',
        url: 'https://www.gstatic.com/generate_204',
        interval: 120,
        timeout: 3000,
        lazy: false,
        proxies: jpNames.slice(),
      }
    );
  } else {
    cleanGroups.unshift({
      name: GROUP_SELECT,
      type: 'select',
      proxies: ['REJECT'],
    });
  }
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
  // 杜绝任何机场订阅在背后把流量直接扔给自动测速组（url-test/fallback/load-balance）：
  // 统一收拢回你的主手动选择组，确保「你选哪个节点就 100% 走哪个节点」。
  if (mainSelectName) {
    var rewritten = [];
    for (var ri = 0; ri < rules.length; ri++) {
      var r = rules[ri];
      if (typeof r === 'string') {
        var parts = r.split(',');
        var last = parts[parts.length - 1];
        if (parts.length >= 2 && autoGroupNames[last]) {
          parts[parts.length - 1] = mainSelectName;
          r = parts.join(',');
        } else if (parts.length >= 3 && last === 'no-resolve' && autoGroupNames[parts[parts.length - 2]]) {
          parts[parts.length - 2] = mainSelectName;
          r = parts.join(',');
        }
      }
      rewritten.push(r);
    }
    rules = rewritten;
  }
  config.rules = claudeRules.concat(rules);

  return config;
}
