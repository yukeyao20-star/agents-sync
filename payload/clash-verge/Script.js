// Global Extended Script for Clash Verge Rev
// 订阅源（JP subgen）已把规则收拢到 Proxies，这里只保留 Claude / Anthropic 流量强制走日本的分组规则。
// 不再改写普通规则的 policy，避免和订阅源重复/打架。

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

  if (jpNames.length > 0) {
    cleanGroups.unshift(
      {
        name: GROUP_SELECT,
        type: 'select',
        proxies: [GROUP_AUTO].concat(jpNames, ['REJECT']),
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
    'IP-CIDR,127.0.0.0/8,DIRECT,no-resolve',
    'IP-CIDR6,::1/128,DIRECT,no-resolve',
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
    'PROCESS-NAME,claude,' + target,
  ];

  var rules = Array.isArray(config.rules) ? config.rules : [];
  config.rules = claudeRules.concat(rules);

  return config;
}
