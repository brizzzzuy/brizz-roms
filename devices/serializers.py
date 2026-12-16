from core.serializers import clean, file_url, iso


def device_dict(d):
    return {
        'brand': clean(d.brand),
        'name': d.name,
        'codename': d.codename,
        'maintainer': clean(d.maintainer),
        'latest_version': clean(d.latest_version),
        'released_date': iso(d.released_date),
        'size': clean(d.size),
        'image': file_url(d.image),
    }


def build_dict(b):
    return {
        'build_version': b.build_version,
        'android_version': clean(b.android_version),
        'build_type': clean(b.build_type),
        'size': clean(b.size),
        'release_date': iso(b.release_date),
        'is_maintained': b.is_maintained,
        'download_link': clean(b.download_link),
        'changelog_link': clean(b.changelog_link),
        'install_guide_link': clean(b.install_guide_link),
        'notes': None,
    }
