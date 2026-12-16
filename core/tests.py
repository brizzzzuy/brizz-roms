from django.test import TestCase
from django.urls import reverse

from core.models import TeamMember
from core.testing import page_data


class PortsRoutingTests(TestCase):
    def test_urls_live_under_ports(self):
        self.assertEqual(reverse('core:home'), '/ports/')
        self.assertEqual(reverse('core:about_page'), '/ports/about/')
        self.assertEqual(reverse('devices:device_detail', args=['ziyi']), '/ports/devices/ziyi/')
        self.assertEqual(reverse('tweaks:tweak_list'), '/ports/tweaks/')
        self.assertEqual(reverse('blog:post_list'), '/ports/blog/')

    def test_ports_pages_answer(self):
        for path in ['/ports/', '/ports/devices/', '/ports/tweaks/', '/ports/blog/', '/ports/about/']:
            self.assertEqual(self.client.get(path).status_code, 200, path)

    def test_old_paths_are_not_served_by_django(self):
        # nginx turns these into 301s to /ports/...; Django never sees them.
        self.assertEqual(self.client.get('/devices/').status_code, 404)

    def test_admin_stays_at_root(self):
        self.assertEqual(self.client.get('/admin/login/').status_code, 200)


class AboutPageDataTests(TestCase):
    def test_members_shape(self):
        TeamMember.objects.create(name='brizz', role='maintainer')
        data = page_data(self.client.get('/ports/about/'))
        self.assertEqual(data['members'], [
            {'name': 'brizz', 'role': 'maintainer', 'codename': None, 'avatar': None},
        ])
