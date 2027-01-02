#!/usr/bin/env python3
"""설치기 exe를 Microsoft Store용 MSIX로 묶습니다. Windows SDK 없이 어디서나 됩니다.

서명은 하지 않습니다. 심사를 통과하면 Store가 서명합니다.
--name, --publisher, --publisher-display 값은 Partner Center의 '제품 ID' 화면에 있습니다.
게시자 이름은 공개 저장소나 공개 로그에 남기지 말고, 내 PC에서 실행할 때만 넣으세요.
"""
import argparse, base64, hashlib, re, struct, zlib
from pathlib import Path
from xml.sax.saxutils import escape, quoteattr

HERE = Path(__file__).resolve().parent
BLOCK = 65536  # MSIX 규격: 64KB마다 SHA-256

p = argparse.ArgumentParser()
p.add_argument("--exe", required=True)
p.add_argument("--name", required=True)
p.add_argument("--publisher", required=True)
p.add_argument("--publisher-display", required=True)
p.add_argument("--display", required=True, help="예약한 앱 이름과 같아야 함")
p.add_argument("--version", required=True, help="1.8.0.0처럼 네 자리, 마지막은 0")
p.add_argument("--out", required=True)
p.add_argument("--alias", default="", help="시험용: 명령창에서 부를 이름")
a = p.parse_args()
if not re.fullmatch(r"\d+\.\d+\.\d+\.0", a.version):
    p.error("버전은 1.8.0.0처럼 쓰고 마지막은 0이어야 합니다")

manifest = (HERE / "AppxManifest.xml").read_text(encoding="utf-8")
alias = ""
if a.alias:
    alias = ('<Extensions><uap3:Extension Category="windows.appExecutionAlias" Executable="Setup.exe" '
             'EntryPoint="Windows.FullTrustApplication"><uap3:AppExecutionAlias><desktop:ExecutionAlias '
             f'Alias={quoteattr(a.alias)}/></uap3:AppExecutionAlias></uap3:Extension></Extensions>')
manifest = manifest.replace("<!-- @ALIAS@ -->", alias)
for key, value in {"NAME": a.name, "PUBLISHER": a.publisher, "VERSION": a.version,
                   "DISPLAY": a.display, "PUBLISHER_DISPLAY": a.publisher_display}.items():
    manifest = manifest.replace(f"@{key}@", escape(value, {'"': "&quot;"}))

files = [("Setup.exe", Path(a.exe).read_bytes())]
files += [(f"assets/{f.name}", f.read_bytes()) for f in sorted((HERE / "assets").glob("*.png"))]
files.append(("AppxManifest.xml", manifest.encode()))

blockmap = ['<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n<BlockMap xmlns="http://schemas.microsoft.com/appx/2010/blockmap" '
            'HashMethod="http://www.w3.org/2001/04/xmlenc#sha256">']
for name, data in files:
    blocks = "".join(f'<Block Hash="{base64.b64encode(hashlib.sha256(data[i:i + BLOCK]).digest()).decode()}"/>'
                     for i in range(0, len(data), BLOCK))
    win = name.replace("/", "\\")
    blockmap.append(f'<File Name="{win}" Size="{len(data)}" LfhSize="{30 + len(name)}">{blocks}</File>')
blockmap.append("</BlockMap>")
files.append(("AppxBlockMap.xml", "".join(blockmap).encode()))
files.append(("[Content_Types].xml", (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    '<Default Extension="exe" ContentType="application/x-msdownload"/><Default Extension="png" ContentType="image/png"/>'
    '<Default Extension="xml" ContentType="application/vnd.ms-appx.manifest+xml"/>'
    '<Override PartName="/AppxBlockMap.xml" ContentType="application/vnd.ms-appx.blockmap+xml"/></Types>').encode()))

# 압축하지 않은 zip. 모드 jar가 대부분이라 압축해도 거의 줄지 않습니다.
body, central = bytearray(), bytearray()
for name, data in files:
    raw = name.encode("ascii")
    common = struct.pack("<HHHHHIIIHH", 20, 0, 0, 0, 0x5A21, zlib.crc32(data), len(data), len(data), len(raw), 0)
    central += b"PK\x01\x02" + struct.pack("<H", 20) + common + struct.pack("<HHHII", 0, 0, 0, 0, len(body)) + raw
    body += b"PK\x03\x04" + common + raw + data
end = b"PK\x05\x06" + struct.pack("<HHHHIIH", 0, 0, len(files), len(files), len(central), len(body), 0)
Path(a.out).write_bytes(body + central + end)
print(a.out, len(body) + len(central) + len(end), "bytes")
