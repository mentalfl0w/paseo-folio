"""Development-only template build with python-docx and python-pptx."""
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml.ns import qn
from pptx import Presentation
from pptx.util import Inches as PI, Pt as PP
from pptx.dml.color import RGBColor as PC
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from pathlib import Path
from zipfile import ZipFile, ZIP_STORED
import io,base64,json
def packed(obj):
    buf=io.BytesIO();obj.save(buf);buf.seek(0)
    out=io.BytesIO()
    with ZipFile(buf) as source,ZipFile(out,'w',compression=ZIP_STORED) as dest:
        for n in source.namelist(): dest.writestr(n,source.read(n))
    return base64.b64encode(out.getvalue()).decode()
d=Document()
sec=d.sections[0]
sec.page_width=Inches(8.27);sec.page_height=Inches(11.69)
sec.top_margin=sec.bottom_margin=Inches(.8);sec.left_margin=sec.right_margin=Inches(.9)
for name,sz,color in [('Normal',12,'23352F'),('Title',26,'12594C'),('Heading 1',17,'12594C'),('Heading 2',14,'12594C')]:
    s=d.styles[name];s.font.name='Arial';s.font.size=Pt(sz);s.font.color.rgb=RGBColor.from_string(color)
    s.element.get_or_add_rPr().rFonts.set(qn('w:eastAsia'),'Noto Sans CJK SC')
    if name=='Normal':
        s.paragraph_format.space_after=Pt(8);s.paragraph_format.line_spacing=1.3
d.add_paragraph('FOLIO_BODY_MARKER')
d.core_properties.title='Folio document'
r=Presentation();r.slide_width=PI(13.333333);r.slide_height=PI(7.5)
def box(s,x,y,w,h,text,size,color,bold=False,sh=None):
    if sh is None: sh=s.shapes.add_textbox(PI(x),PI(y),PI(w),PI(h))
    else: sh.left,sh.top,sh.width,sh.height=PI(x),PI(y),PI(w),PI(h)
    tf=sh.text_frame;tf.clear()
    tf.margin_left=tf.margin_right=PI(0);tf.margin_top=tf.margin_bottom=PI(0);tf.word_wrap=True
    tf.vertical_anchor=MSO_ANCHOR.MIDDLE
    p=tf.paragraphs[0];run=p.add_run();run.text=text
    run.font.name='Arial';run.font.size=PP(size);run.font.bold=bold;run.font.color.rgb=PC.from_string(color)
    return sh
for i in range(1,9):
    s=r.slides.add_slide(r.slide_layouts[5])
    s.background.fill.solid();s.background.fill.fore_color.rgb=PC.from_string('FFFFFF')
    bar=s.shapes.add_shape(MSO_SHAPE.RECTANGLE,PI(.56),PI(.62),PI(.12),PI(1.02));bar.fill.solid();bar.fill.fore_color.rgb=PC.from_string('126456');bar.line.fill.background()
    box(s,.85,.55,11.7,1.1,f'FOLIO_TITLE_{i}',31,'163B32',True,s.shapes.title)
    line=s.shapes.add_shape(MSO_SHAPE.RECTANGLE,PI(.85),PI(1.83),PI(11.55),PI(.025));line.fill.solid();line.fill.fore_color.rgb=PC.from_string('D6E4DF');line.line.fill.background()
    for j in range(1,6):box(s,.92,1.99+(j-1)*.88,11.45,.82,f'FOLIO_BODY_{i}_{j}',21,'273A34')
r.core_properties.title='Folio presentation'
Path('office/templates.mjs').write_text('export const word='+json.dumps(packed(d))+';\nexport const deck='+json.dumps(packed(r))+';\n')
