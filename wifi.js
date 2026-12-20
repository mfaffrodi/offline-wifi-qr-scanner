(function (root) {
  "use strict";

  function unescapeWifiValue(raw) {
    let value = String(raw);
    if (value.length >= 2 && value.charAt(0) === '"' && value.charAt(value.length - 1) === '"') {
      value = value.slice(1, -1);
    }
    return value.replace(/\\([\\;,:"])/g, "$1");
  }

  function parseWifiFields(body) {
    const fields = {};
    let i = 0;

    while (i < body.length) {
      while (i < body.length && body.charAt(i) === ";") i += 1;
      if (i >= body.length) break;

      let key = "";
      while (i < body.length) {
        const ch = body.charAt(i);
        if (ch === "\\" && i + 1 < body.length) {
          key += body.charAt(i + 1);
          i += 2;
          continue;
        }
        if (ch === ":") {
          i += 1;
          break;
        }
        if (ch === ";") break;
        key += ch;
        i += 1;
      }

      let rawValue = "";
      while (i < body.length) {
        const ch = body.charAt(i);
        if (ch === "\\" && i + 1 < body.length) {
          rawValue += ch + body.charAt(i + 1);
          i += 2;
          continue;
        }
        if (ch === ";") {
          i += 1;
          break;
        }
        rawValue += ch;
        i += 1;
      }

      const normalizedKey = key.trim().toUpperCase();
      if (normalizedKey) fields[normalizedKey] = unescapeWifiValue(rawValue);
    }

    return fields;
  }

  function normalizeSecurity(typeValue, password, transitionDisable) {
    const type = String(typeValue || "").trim().toUpperCase().replace(/\s+/g, "");
    if (!type) return password ? "WPA" : "nopass";
    if (type === "NOPASS" || type === "NONE" || type === "OPEN") return "nopass";
    if (type === "WEP") return "WEP";
    if (type === "SAE" || type === "WPA3" || type === "WPA3-SAE" || type === "WPA3SAE") return "SAE";
    if (transitionDisable === "1" && password) return "SAE";
    if (
      type === "WPA" ||
      type === "WPA2" ||
      type === "WPA2-PSK" ||
      type === "WPA2PSK" ||
      type === "WPA/WPA2" ||
      type === "WPA-PSK" ||
      type === "WPAPSK"
    ) {
      return "WPA";
    }
    if (type.indexOf("EAP") !== -1 || type.indexOf("ENTERPRISE") !== -1) return "enterprise";
    return password ? "WPA" : "nopass";
  }

  function parseWifiQr(raw) {
    const text = String(raw || "").replace(/^\uFEFF/, "").trim();
    if (!text) return { ok: false, error: "The QR code was empty." };

    if (/^DPP:/i.test(text)) {
      return {
        ok: false,
        error: "This is a Wi-Fi Easy Connect code. Scan a password QR that starts with WIFI:.",
        raw: text,
      };
    }

    if (!/^WIFI:/i.test(text)) {
      return {
        ok: false,
        error: "This QR code is not a Wi-Fi network code.",
        raw: text,
      };
    }

    const fields = parseWifiFields(text.slice(5));
    const ssid = fields.S || "";
    if (!ssid) {
      return { ok: false, error: "The Wi-Fi QR code is missing a network name.", raw: text };
    }

    const password = fields.P || "";
    const security = normalizeSecurity(fields.T, password, fields.R);
    const hidden = /^(true|1|yes)$/i.test(String(fields.H || ""));
    const enterprise = security === "enterprise" || Boolean(fields.E || fields.I || fields.PH2);

    return {
      ok: true,
      raw: text,
      ssid: ssid,
      password: security === "nopass" ? "" : password,
      security: enterprise ? "enterprise" : security,
      hidden: hidden,
      enterprise: enterprise,
      identity: fields.I || "",
      eap: fields.E || "",
    };
  }

  function xmlEscape(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function ssidToHex(ssid) {
    const bytes = new TextEncoder().encode(ssid);
    let hex = "";
    for (let i = 0; i < bytes.length; i += 1) {
      hex += bytes[i].toString(16).padStart(2, "0");
    }
    return hex.toUpperCase();
  }

  function isHex(value, length) {
    return new RegExp("^[0-9A-Fa-f]{" + length + "}$").test(value);
  }

  function profileAuth(security) {
    if (security === "nopass") return { authentication: "open", encryption: "none", useKey: false };
    if (security === "WEP") return { authentication: "open", encryption: "WEP", useKey: true };
    if (security === "SAE") return { authentication: "WPA3SAE", encryption: "AES", useKey: true };
    return { authentication: "WPA2PSK", encryption: "AES", useKey: true };
  }

  function keySettings(network) {
    const password = network.password || "";
    if (network.security === "WEP") {
      const networkKey = isHex(password, 10) || isHex(password, 26);
      return { keyType: networkKey ? "networkKey" : "passPhrase", keyMaterial: password };
    }
    if (isHex(password, 64)) {
      return { keyType: "networkKey", keyMaterial: password };
    }
    return { keyType: "passPhrase", keyMaterial: password };
  }

  function buildWlanProfileXml(network, authenticationOverride) {
    const auth = profileAuth(network.security);
    if (authenticationOverride) auth.authentication = authenticationOverride;
    const profileName = xmlEscape(network.ssid);
    const ssidName = xmlEscape(network.ssid);
    const ssidHex = ssidToHex(network.ssid);
    const hiddenXml = network.hidden ? "        <nonBroadcast>true</nonBroadcast>\n" : "";
    let sharedKeyXml = "";

    if (auth.useKey) {
      const key = keySettings(network);
      sharedKeyXml =
        "            <sharedKey>\n" +
        "                <keyType>" + key.keyType + "</keyType>\n" +
        "                <protected>false</protected>\n" +
        "                <keyMaterial>" + xmlEscape(key.keyMaterial) + "</keyMaterial>\n" +
        "            </sharedKey>\n";
    }

    return (
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<WLANProfile xmlns="http://www.microsoft.com/networking/WLAN/profile/v1">\n' +
      "    <name>" + profileName + "</name>\n" +
      "    <SSIDConfig>\n" +
      "        <SSID>\n" +
      "            <hex>" + ssidHex + "</hex>\n" +
      "            <name>" + ssidName + "</name>\n" +
      "        </SSID>\n" +
      hiddenXml +
      "    </SSIDConfig>\n" +
      "    <connectionType>ESS</connectionType>\n" +
      "    <connectionMode>auto</connectionMode>\n" +
      "    <MSM>\n" +
      "        <security>\n" +
      "            <authEncryption>\n" +
      "                <authentication>" + auth.authentication + "</authentication>\n" +
      "                <encryption>" + auth.encryption + "</encryption>\n" +
      "                <useOneX>false</useOneX>\n" +
      "            </authEncryption>\n" +
      sharedKeyXml +
      "        </security>\n" +
      "    </MSM>\n" +
      "</WLANProfile>\n"
    );
  }

  function utf8ToBase64(text) {
    const bytes = new TextEncoder().encode(text);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  function psSingleQuote(value) {
    return "'" + String(value).replace(/'/g, "''") + "'";
  }

  function passwordWarning(network) {
    if (network.security === "nopass" || network.security === "enterprise") return "";
    const password = network.password || "";
    if (!password) return "This code has no password, so Windows may not join a locked network.";
    if (network.security === "WEP") return "";
    if (password.length < 8 && !isHex(password, 64)) {
      return "WPA passwords are usually 8 to 63 characters. Windows may reject this key.";
    }
    if (password.length > 63 && !isHex(password, 64)) {
      return "This password is longer than 63 characters. Windows may reject this key.";
    }
    return "";
  }

  function buildConnectPowerShell(network) {
    const primaryXml = buildWlanProfileXml(network);
    const fallbackXml = network.security === "WPA" ? buildWlanProfileXml(network, "WPA3SAE") : "";
    const lines = [
      "$ErrorActionPreference = 'Stop'",
      "$profileName = " + psSingleQuote(network.ssid),
      "$primaryXml = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('" + utf8ToBase64(primaryXml) + "'))",
      fallbackXml
        ? "$fallbackXml = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('" + utf8ToBase64(fallbackXml) + "'))"
        : "$fallbackXml = $null",
      "$path = Join-Path $env:TEMP 'wifi-qr-profile.xml'",
      "function Add-AndConnect([string]$xml) {",
      "  [IO.File]::WriteAllText($path, $xml, (New-Object Text.UTF8Encoding $false))",
      "  netsh wlan add profile filename=\"$path\" user=current | Out-Host",
      "  if ($LASTEXITCODE -ne 0) { return $false }",
      "  netsh wlan connect name=\"$profileName\" | Out-Host",
      "  Start-Sleep -Seconds 3",
      "  $iface = netsh wlan show interfaces",
      "  $iface | Out-Host",
      "  return [bool]($iface | Select-String -SimpleMatch $profileName)",
      "}",
      "Write-Host ('Connecting this laptop to ' + $profileName + ' ...')",
      "$ok = Add-AndConnect $primaryXml",
      "if (-not $ok -and $fallbackXml) {",
      "  Write-Host 'Retrying with WPA3...'",
      "  $ok = Add-AndConnect $fallbackXml",
      "}",
      "if ($ok) { Write-Host 'Connected, or Windows is finishing the join.' }",
      "else { Write-Host 'Windows could not join that network. Check the password and that the Wi-Fi adapter is on.' }",
      "Write-Host ''",
      "Write-Host 'Press Enter to close.'",
      "[void][Console]::ReadLine()",
    ];
    return lines.join("\r\n");
  }

  function buildConnectCmd(network) {
    const payload = utf8ToBase64(buildConnectPowerShell(network));
    return (
      "@echo off\r\n" +
      "title Connect this laptop to Wi-Fi\r\n" +
      "powershell -NoProfile -ExecutionPolicy Bypass -Command \"iex ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('" +
      payload +
      "')))\"\r\n"
    );
  }

  function safeDownloadName(ssid) {
    const cleaned = String(ssid).replace(/[<>:\"/\\|?*\x00-\x1F]/g, "_").trim() || "wifi";
    return "join-" + cleaned.slice(0, 40) + ".cmd";
  }

  const api = {
    parseWifiQr: parseWifiQr,
    parseWifiFields: parseWifiFields,
    buildWlanProfileXml: buildWlanProfileXml,
    buildConnectCmd: buildConnectCmd,
    passwordWarning: passwordWarning,
    safeDownloadName: safeDownloadName,
    ssidToHex: ssidToHex,
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WifiQr = api;
})(typeof self !== "undefined" ? self : this);
