"""Use the existing AI Daily Pulse scoring rules. Only aggregate measurements leave Python."""
import json,os,sys
from datetime import date,timedelta
from vendor.collect import build_daily_report

folder=os.getenv('AI_DAILY_PULSE_DATA_DIR',os.path.expanduser('~/.gemini/antigravity/plugin_data/ai-daily-pulse'))
end=date.fromisoformat(sys.argv[1])
for n in range(int(sys.argv[2])):
    day=str(end-timedelta(days=n))
    r=build_daily_report(day,data_dir=folder,include_recent=False)
    result=dict(date=day,score=r['score'],max=r['maxScore'],badge=r['badge']['text'],
      dims=[{k:d[k] for k in ['key','label','value','weight','ref','score','unit']} for d in r['dimensions']],
      hourly=r['hourly']['events'],tokens=r['totals']['tokens']['total'],
      turns=r['totals']['user_turns'],done=r['totals']['completed_turns'],
      main=r['totals']['main_threads'],sub=r['totals']['subagent_threads'],
      tools=[dict(id=t['id'],tokens=t['tokens']['total'],models=t['model_calls'],calls=t['tool_calls']) for t in r['tools'] if t['active']])
    print(json.dumps(result,ensure_ascii=False),flush=True)
