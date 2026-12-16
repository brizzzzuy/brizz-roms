from django.shortcuts import render

from blog.models import Post
from devices.models import Device
from devices.serializers import device_dict

from .models import TeamMember
from .serializers import member_dict


def home(request):
    devices = Device.objects.all().order_by('name')
    guide_post = Post.objects.filter(title__icontains='guide').order_by('-created_on').first()
    return render(request, 'core/home.html', {
        'devices': devices,
        'guide_post': guide_post,
        'page_data': {'devices': [device_dict(d) for d in devices]},
    })


def about(request):
    team_members = TeamMember.objects.all()
    # The team page links each person to the device they maintain, matched by name.
    maintained = {}
    for d in Device.objects.order_by('name'):
        maintained.setdefault(d.maintainer, d.codename)
    return render(request, 'core/about.html', {
        'team_members': team_members,
        'page_data': {'members': [member_dict(m, maintained.get(m.name)) for m in team_members]},
    })
