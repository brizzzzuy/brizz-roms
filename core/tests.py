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


class HomePageTests(TestCase):
    def setUp(self):
        from devices.models import Device
        Device.objects.create(name='Xiaomi 13 Lite', codename='ziyi', brand='Xiaomi',
                              maintainer='brizz', latest_version='HyperOS 3.0.7.0', size='N/A')

    def test_uses_new_design_with_db_devices(self):
        html = self.client.get('/ports/').content.decode()
        self.assertIn('static/ports/home.js', html)
        self.assertIn('Xiaomi 13 Lite', html)
        self.assertIn('HyperOS 3.0.7.0', html)
        self.assertNotIn('<dt>Size</dt>', html)  # 'N/A' is not shown

    def test_guide_button_falls_back_to_blog_list(self):
        html = self.client.get('/ports/').content.decode()
        self.assertIn('href="/ports/blog/"', html)
        self.assertNotIn('flashing-guide-for-ziyi', html)

    def test_guide_button_links_guide_post(self):
        from django.contrib.auth.models import User
        from blog.models import Post
        Post.objects.create(title='Flashing guide for ziyi', slug='flashing-guide-for-ziyi',
                            author=User.objects.create(username='brizz'), content='x')
        html = self.client.get('/ports/').content.decode()
        self.assertIn('href="/ports/blog/flashing-guide-for-ziyi/"', html)


class AboutPageTests(TestCase):
    def test_member_links_device_they_maintain(self):
        from devices.models import Device
        TeamMember.objects.create(name='brizz', role='Maintainer')
        Device.objects.create(name='Xiaomi 13 Lite', codename='ziyi', brand='Xiaomi', maintainer='brizz')
        response = self.client.get('/ports/about/')
        html = response.content.decode()
        self.assertIn('static/ports/about/scene.js', html)
        self.assertIn('href="/ports/devices/ziyi/"', html)
        self.assertEqual(page_data(response)['members'][0]['codename'], 'ziyi')

    def test_member_without_device_has_no_link(self):
        TeamMember.objects.create(name='wannqn', role='Designer')
        response = self.client.get('/ports/about/')
        html = response.content.decode()
        self.assertIn('<p class="role">Designer</p>', html)
        self.assertIsNone(page_data(response)['members'][0]['codename'])
