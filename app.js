(function () {
  "use strict";

  const camera = document.getElementById("camera");
  const frame = document.getElementById("frame");
  const viewfinder = document.getElementById("viewfinder");
  const startBtn = document.getElementById("startBtn");
  const stopBtn = document.getElementById("stopBtn");
  const fileInput = document.getElementById("fileInput");
  const pasteInput = document.getElementById("pasteInput");
  const pasteBtn = document.getElementById("pasteBtn");
  const scanStatus = document.getElementById("scanStatus");
  const resultStatus = document.getElementById("resultStatus");
  const details = document.getElementById("details");
  const ssidValue = document.getElementById("ssidValue");
  const securityValue = document.getElementById("securityValue");
  const hiddenValue = document.getElementById("hiddenValue");
  const passwordValue = document.getElementById("passwordValue");
  const togglePassword = document.getElementById("togglePassword");
  const warnText = document.getElementById("warnText");
  const errorText = document.getElementById("errorText");
  const connectBtn = document.getElementById("connectBtn");
  const copyBtn = document.getElementById("copyBtn");
  const againBtn = document.getElementById("againBtn");
  const offlineBanner = document.getElementById("offlineBanner");

  const canvasContext = frame.getContext("2d", { willReadFrequently: true });
  let stream = null;
  let scanning = false;
  let detector = null;
  let currentNetwork = null;
  let passwordVisible = false;
  let lastScanAt = 0;

  function setScanStatus(message) {
    scanStatus.textContent = message;
  }

  function showError(message) {
    errorText.hidden = !message;
    errorText.textContent = message || "";
  }

  function showWarn(message) {
    warnText.hidden = !message;
    warnText.textContent = message || "";
  }

  function securityLabel(network) {
    if (network.enterprise) return "Enterprise / 802.1X";
    if (network.security === "nopass") return "Open, no password";
    if (network.security === "WEP") return "WEP";
    if (network.security === "SAE") return "WPA3";
    return "WPA / WPA2";
  }

  function renderNetwork(network) {
    currentNetwork = network;
    passwordVisible = false;
    details.hidden = false;
    ssidValue.textContent = network.ssid;
    securityValue.textContent = securityLabel(network);
    hiddenValue.textContent = network.hidden ? "Yes" : "No";
    passwordValue.textContent = network.password ? "••••••••" : "None";
    togglePassword.hidden = !network.password;
    togglePassword.textContent = "Show";
    connectBtn.disabled = network.enterprise;
    copyBtn.disabled = !network.password;
    againBtn.disabled = false;
    resultStatus.textContent = network.enterprise
      ? "This enterprise network needs a username and extra settings."
      : "Ready to join this network on the laptop.";
    showError("");
    showWarn(
      network.enterprise
        ? "Download is turned off for enterprise Wi-Fi. Use the copied details in Windows settings."
        : WifiQr.passwordWarning(network)
    );
  }

  function handleDecodedText(text) {
    const parsed = WifiQr.parseWifiQr(text);
    if (!parsed.ok) {
      details.hidden = true;
      currentNetwork = null;
      connectBtn.disabled = true;
      copyBtn.disabled = true;
      againBtn.disabled = false;
      resultStatus.textContent = "The code was read, but it is not a usable Wi-Fi QR.";
      showWarn("");
      showError(parsed.error + (parsed.raw ? " Contents: " + parsed.raw : ""));
      return;
    }
    renderNetwork(parsed);
    stopCamera();
    setScanStatus("QR code read. Camera stopped.");
  }

  async function decodeWithBarcodeDetector(source) {
    if (!("BarcodeDetector" in window)) return "";
    if (!detector) {
      try {
        detector = new BarcodeDetector({ formats: ["qr_code"] });
      } catch (err) {
        detector = null;
        return "";
      }
    }
    const codes = await detector.detect(source);
    return codes && codes.length ? codes[0].rawValue : "";
  }

  function decodeWithJsQr(imageData) {
    if (typeof jsQR !== "function") return "";
    const code = jsQR(imageData.data, imageData.width, imageData.height, {
      inversionAttempts: "attemptBoth",
    });
    return code && code.data ? code.data : "";
  }

  function drawSource(source, width, height) {
    const maxWidth = 720;
    const scale = Math.min(1, maxWidth / width);
    frame.width = Math.max(1, Math.round(width * scale));
    frame.height = Math.max(1, Math.round(height * scale));
    canvasContext.drawImage(source, 0, 0, frame.width, frame.height);
    return canvasContext.getImageData(0, 0, frame.width, frame.height);
  }

  async function scanCurrentFrame() {
    if (!scanning || camera.readyState < 2) return;
    const now = Date.now();
    if (now - lastScanAt < 180) {
      requestAnimationFrame(scanCurrentFrame);
      return;
    }
    lastScanAt = now;

    try {
      const nativeValue = await decodeWithBarcodeDetector(camera);
      if (nativeValue) {
        handleDecodedText(nativeValue);
        return;
      }
    } catch (err) {
      detector = null;
    }

    const imageData = drawSource(camera, camera.videoWidth, camera.videoHeight);
    const value = decodeWithJsQr(imageData);
    if (value) {
      handleDecodedText(value);
      return;
    }

    if (scanning) requestAnimationFrame(scanCurrentFrame);
  }

  async function startCamera() {
    showError("");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setScanStatus("This browser cannot open the camera.");
      showError("Use Chrome or Edge, then start the page with start.bat.");
      return;
    }

    if (!window.isSecureContext) {
      setScanStatus("Camera is blocked on this address.");
      showError("Open the page from start.bat so it runs on http://127.0.0.1.");
      return;
    }

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
      });
      camera.srcObject = stream;
      await camera.play();
      scanning = true;
      viewfinder.classList.add("live");
      startBtn.disabled = true;
      stopBtn.disabled = false;
      setScanStatus("Looking for a QR code...");
      requestAnimationFrame(scanCurrentFrame);
    } catch (err) {
      const name = err && err.name ? err.name : "Error";
      setScanStatus("Camera could not start.");
      if (name === "NotAllowedError") showError("Camera permission was denied.");
      else if (name === "NotFoundError") showError("No camera was found on this laptop.");
      else showError("Camera error: " + name);
    }
  }

  function stopCamera() {
    scanning = false;
    if (stream) {
      stream.getTracks().forEach(function (track) {
        track.stop();
      });
      stream = null;
    }
    camera.srcObject = null;
    viewfinder.classList.remove("live");
    startBtn.disabled = false;
    stopBtn.disabled = true;
    if (scanStatus.textContent.indexOf("QR code read") !== 0) {
      setScanStatus("Camera is off.");
    }
  }

  function scanImageFile(file) {
    if (!file) return;
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = async function () {
      URL.revokeObjectURL(url);
      setScanStatus("Reading the uploaded image...");
      try {
        const nativeValue = await decodeWithBarcodeDetector(image);
        if (nativeValue) {
          handleDecodedText(nativeValue);
          return;
        }
      } catch (err) {
        detector = null;
      }
      const imageData = drawSource(image, image.naturalWidth, image.naturalHeight);
      const value = decodeWithJsQr(imageData);
      if (value) handleDecodedText(value);
      else {
        setScanStatus("No QR code found in that image.");
        showError("Try a clearer photo, or paste the WIFI: text.");
      }
    };
    image.onerror = function () {
      URL.revokeObjectURL(url);
      showError("That image could not be opened.");
    };
    image.src = url;
  }

  function downloadConnectScript() {
    if (!currentNetwork || currentNetwork.enterprise) return;
    const blob = new Blob([WifiQr.buildConnectCmd(currentNetwork)], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = WifiQr.safeDownloadName(currentNetwork.ssid);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    resultStatus.textContent = "Connect script downloaded. Run that .cmd file to join the network.";
  }

  async function copyPassword() {
    if (!currentNetwork || !currentNetwork.password) return;
    try {
      await navigator.clipboard.writeText(currentNetwork.password);
      resultStatus.textContent = "Password copied.";
    } catch (err) {
      pasteInput.value = currentNetwork.password;
      pasteInput.select();
      resultStatus.textContent = "Copy failed. The password is selected in the paste box.";
    }
  }

  function resetScan() {
    currentNetwork = null;
    details.hidden = true;
    connectBtn.disabled = true;
    copyBtn.disabled = true;
    againBtn.disabled = true;
    showError("");
    showWarn("");
    resultStatus.textContent = "Scan a code to see the network details.";
    startCamera();
  }

  startBtn.addEventListener("click", startCamera);
  stopBtn.addEventListener("click", stopCamera);
  pasteBtn.addEventListener("click", function () {
    handleDecodedText(pasteInput.value);
  });
  fileInput.addEventListener("change", function () {
    scanImageFile(fileInput.files && fileInput.files[0]);
    fileInput.value = "";
  });
  connectBtn.addEventListener("click", downloadConnectScript);
  copyBtn.addEventListener("click", copyPassword);
  againBtn.addEventListener("click", resetScan);
  togglePassword.addEventListener("click", function () {
    if (!currentNetwork || !currentNetwork.password) return;
    passwordVisible = !passwordVisible;
    passwordValue.textContent = passwordVisible ? currentNetwork.password : "••••••••";
    togglePassword.textContent = passwordVisible ? "Hide" : "Show";
  });

  if (location.protocol === "file:") {
    offlineBanner.innerHTML =
      "This copy is fully offline. Double-click <code>start.bat</code> so Chrome or Edge can use the camera. Image upload and pasted QR text also work without a network.";
  } else if (location.hostname === "127.0.0.1" || location.hostname === "localhost") {
    offlineBanner.textContent =
      "Running locally. Camera scanning, QR decoding, and the connect script all work without internet.";
  }
})();
