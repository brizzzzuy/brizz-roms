import json


def page_data(response):
    """Parse the #page-data JSON block a ports page emits."""
    html = response.content.decode()
    start = html.index('id="page-data"')
    start = html.index('>', start) + 1
    end = html.index('</script>', start)
    return json.loads(html[start:end])
