from django.shortcuts import render

from devices.models import Device
from devices.serializers import device_dict

from .models import TeamMember
from .serializers import member_dict


def home(request):
    devices = Device.objects.all().order_by('name')
    return render(request, 'core/home.html', {
        'devices': devices,
        'page_data': {'devices': [device_dict(d) for d in devices]},
    })


def about(request):
    team_members = TeamMember.objects.all()
    return render(request, 'core/about.html', {
        'team_members': team_members,
        'page_data': {'members': [member_dict(m) for m in team_members]},
    })
