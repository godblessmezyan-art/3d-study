"""Exercise the local Blender MCP bridge in isolation and compare the shipped mesh.

Run with Python mcp 1.x and BLENDER_BIN pointing to Blender (tested on 5.3.1).
"""
import asyncio
import hashlib
import json
import os
from pathlib import Path
import shutil
import sys
from tempfile import TemporaryDirectory

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

ROOT = Path(__file__).resolve().parents[1]
MESHES = {
    'loggia': Path('apps/web/train/heritage/loggia-mesh.js'),
    'sunfalcon': Path('apps/web/train/wildlife/sunfalcon.js'),
}


async def verify(stage: Path) -> None:
    # Both scripts resolve outputs relative to their own checkout. Copy them
    # together so even an interrupted render cannot modify the game files.
    (stage / 'scripts').mkdir()
    for asset in MESHES.values():
        (stage / asset).parent.mkdir(parents=True)
    for name in ('skybound-blender-mcp.py', 'bake-skybound-falcon.py', 'bake-skybound-loggia.py'):
        shutil.copyfile(ROOT / 'scripts' / name, stage / 'scripts' / name)

    server = StdioServerParameters(
        command=sys.executable,
        args=['scripts/skybound-blender-mcp.py'],
        cwd=stage,
        env={k: os.environ[k] for k in ('BLENDER_BIN', 'PYTHONPATH', 'TMP', 'TMPDIR') if k in os.environ},
    )
    async with stdio_client(server) as (reader, writer), ClientSession(reader, writer) as client:
        await client.initialize()
        for name, asset in MESHES.items():
            result = await client.call_tool(f'bake_{name}', {'preview': True})
            if result.isError:
                raise RuntimeError(result.content)
            compare(stage, name, asset, json.loads(result.content[0].text))


def compare(stage: Path, name: str, asset: Path, report: dict) -> None:
    mesh = (stage / asset).read_bytes()
    digest = hashlib.sha256(mesh).hexdigest()
    if mesh != (ROOT / asset).read_bytes() or digest != report['sha256']:
        raise ValueError(f'Baked mesh differs from the game asset or MCP digest ({digest})')
    studio = stage / '.tmp/skybound-studio'
    if not (studio / f'{name}.blend').stat().st_size:
        raise ValueError('Empty Blender source')
    if not (studio / f'{name}.png').read_bytes().startswith(b'\x89PNG\r\n\x1a\n'):
        raise ValueError('Invalid studio preview')
    print(f'{name} MCP bake matched {len(mesh)} bytes, SHA-256 {digest}')


if __name__ == '__main__':
    with TemporaryDirectory(prefix='skybound-blender-') as directory:
        asyncio.run(verify(Path(directory)))
