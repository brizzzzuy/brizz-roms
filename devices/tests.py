from django.test import TestCase

from core.testing import page_data
from devices.models import Build, Device
from devices.serializers import build_dict, device_dict


def make_device(**kw):
    base = dict(name='Xiaomi 13 Lite', codename='ziyi', brand='Xiaomi', maintainer='brizz')
    base.update(kw)
    return Device.objects.create(**base)


class SerializerTests(TestCase):
    def test_device_dict_turns_placeholders_into_null(self):
        d = make_device(latest_version='N/A', size='')
        out = device_dict(d)
        self.assertIsNone(out['latest_version'])
        self.assertIsNone(out['size'])
        self.assertIsNone(out['image'])
        self.assertIsNone(out['released_date'])
        self.assertEqual(out['codename'], 'ziyi')

    def test_build_dict_blank_links_are_null(self):
        b = Build.objects.create(device=make_device(), android_version='16', build_version='3.0.7.0',
                                 size='5 GB', download_link='https://example.org/a.zip')
        out = build_dict(b)
        self.assertIsNone(out['changelog_link'])
        self.assertIsNone(out['install_guide_link'])
        self.assertIsNone(out['notes'])
        self.assertEqual(out['download_link'], 'https://example.org/a.zip')
        self.assertEqual(out['release_date'], b.release_date.isoformat())


class PageDataTests(TestCase):
    def test_list_page_data_escapes_awkward_names(self):
        name = 'Mi "13" </script> Лайт'
        make_device(name=name)
        response = self.client.get('/ports/devices/')
        self.assertEqual(page_data(response)['devices'][0]['name'], name)

    def test_detail_page_data(self):
        d = make_device()
        Build.objects.create(device=d, android_version='16', build_version='3.0.7.0',
                             size='5 GB', download_link='https://example.org/a.zip')
        data = page_data(self.client.get('/ports/devices/ziyi/'))
        self.assertEqual(data['device']['codename'], 'ziyi')
        self.assertEqual([b['build_version'] for b in data['builds']], ['3.0.7.0'])


class DevicePagesTests(TestCase):
    def test_list_uses_new_design_and_brand_buttons(self):
        make_device()
        make_device(name='Poco F5', codename='marble', brand='POCO')
        html = self.client.get('/ports/devices/').content.decode()
        self.assertIn('static/ports/devices/scene.js', html)
        self.assertIn('data-filter="POCO"', html)
        self.assertIn('href="/ports/devices/marble/"', html)

    def test_brand_query_still_filters(self):
        make_device()
        make_device(name='Poco F5', codename='marble', brand='POCO')
        data = page_data(self.client.get('/ports/devices/?brand=POCO'))
        self.assertEqual([d['codename'] for d in data['devices']], ['marble'])

    def test_detail_with_no_builds(self):
        make_device(name='Redmi Note 13', codename='newdev', brand='Redmi')
        response = self.client.get('/ports/devices/newdev/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(page_data(response)['builds'], [])
        html = response.content.decode()
        self.assertIn('static/ports/device/scene.js', html)
        self.assertIn('<span class="line" aria-hidden="true">Redmi</span>', html)
        self.assertIn('<span class="line" aria-hidden="true">Note 13</span>', html)

    def test_blank_links_are_not_rendered(self):
        d = make_device()
        Build.objects.create(device=d, android_version='16', build_version='3.0.7.0', size='5 GB',
                             download_link='https://example.org/a.zip')
        html = self.client.get('/ports/devices/ziyi/').content.decode()
        self.assertIn('href="https://example.org/a.zip"', html)
        self.assertNotIn('>Changelog<', html)
        self.assertNotIn('href=""', html)
        self.assertNotIn('href="#"', html)
