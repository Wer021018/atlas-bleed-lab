"""Import three synthetic PNGs in a disposable Unreal Editor project.

No user asset paths, map changes, asset saves, renderer or network are needed.
"""
import json
from pathlib import Path
import uuid
import unreal

base = Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()))
destination = '/Game/SheetProbe_' + uuid.uuid4().hex[:12]
tools = unreal.AssetToolsHelpers.get_asset_tools()
report = {
    'engine': unreal.SystemLibrary.get_engine_version().split('-')[0],
    'scope': 'Editor import of synthetic PNGs. No cooking, draw call or mip count measured.',
    'results': {}
}
for name in ('T_Orbit', 'T_Trial', 'T_Aligned', 'T_PotTrial', 'T_PotAligned'):
    source = base / 'SheetProbe' / (name + '.png')
    if not source.is_file():
        raise RuntimeError('Missing input. Run the fixture generator first.')
    t = unreal.AssetImportTask()
    t.set_editor_property('filename', source.as_posix())
    t.set_editor_property('destination_path', destination)
    t.set_editor_property('automated', True)
    t.set_editor_property('save', False)
    t.set_editor_property('replace_existing', False)
    tools.import_asset_tasks([t])
    items = t.get_objects()
    if len(items) != 1 or not isinstance(items[0], unreal.Texture2D):
        raise RuntimeError('Texture import failed for ' + name)
    tex = items[0]
    data = {
        'class': tex.get_class().get_name(),
        'imported': [tex.blueprint_get_size_x(), tex.blueprint_get_size_y()],
        'srgb': tex.get_editor_property('srgb'),
        'mipSetting': tex.get_editor_property('mip_gen_settings').name,
        'uAddress': tex.get_editor_property('address_x').name,
        'vAddress': tex.get_editor_property('address_y').name,
        'compression': tex.get_editor_property('compression_settings').name,
    }
    report['results'][name] = data
    unreal.log('AtlasProbe result ' + name + ' ' + json.dumps(data))
with (base / 'ue-import.json').open('x', encoding='utf-8', newline='\n') as f:
    json.dump(report, f, indent=2, sort_keys=True)
    f.write('\n')
