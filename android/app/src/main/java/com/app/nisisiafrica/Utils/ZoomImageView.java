package com.app.nisisiafrica.Utils;

import android.content.Context;
import android.graphics.Matrix;
import android.graphics.drawable.Drawable;
import android.util.AttributeSet;
import android.view.GestureDetector;
import android.view.MotionEvent;
import android.view.ScaleGestureDetector;

import androidx.appcompat.widget.AppCompatImageView;

public class ZoomImageView extends AppCompatImageView {
    private final Matrix matrix = new Matrix();
    private final float[] values = new float[9];
    private final ScaleGestureDetector scaleDetector;
    private final GestureDetector gestureDetector;
    private float minScale = 1f;
    private float maxScale = 5f;

    public ZoomImageView(Context context) {
        this(context, null);
    }

    public ZoomImageView(Context context, AttributeSet attrs) {
        super(context, attrs);
        setScaleType(ScaleType.MATRIX);
        scaleDetector = new ScaleGestureDetector(context, new ScaleGestureDetector.SimpleOnScaleGestureListener() {
            @Override
            public boolean onScale(ScaleGestureDetector detector) {
                float current = currentScale();
                float next = current * detector.getScaleFactor();
                float factor = detector.getScaleFactor();
                if (next < minScale) factor = minScale / current;
                if (next > maxScale) factor = maxScale / current;
                matrix.postScale(factor, factor, detector.getFocusX(), detector.getFocusY());
                clamp();
                setImageMatrix(matrix);
                return true;
            }
        });
        gestureDetector = new GestureDetector(context, new GestureDetector.SimpleOnGestureListener() {
            @Override
            public boolean onDoubleTap(MotionEvent e) {
                if (currentScale() > minScale + 0.05f) {
                    fitImage();
                } else {
                    matrix.postScale(2.5f, 2.5f, e.getX(), e.getY());
                    clamp();
                    setImageMatrix(matrix);
                }
                return true;
            }

            @Override
            public boolean onScroll(MotionEvent e1, MotionEvent e2, float distanceX, float distanceY) {
                if (currentScale() <= minScale + 0.01f) return false;
                matrix.postTranslate(-distanceX, -distanceY);
                clamp();
                setImageMatrix(matrix);
                return true;
            }
        });
    }

    @Override
    public void setImageDrawable(android.graphics.drawable.Drawable drawable) {
        super.setImageDrawable(drawable);
        post(this::fitImage);
    }

    @Override
    protected void onSizeChanged(int w, int h, int oldw, int oldh) {
        super.onSizeChanged(w, h, oldw, oldh);
        fitImage();
    }

    @Override
    public boolean onTouchEvent(MotionEvent event) {
        scaleDetector.onTouchEvent(event);
        gestureDetector.onTouchEvent(event);
        return true;
    }

    private void fitImage() {
        Drawable drawable = getDrawable();
        if (drawable == null || getWidth() == 0 || getHeight() == 0) return;
        float dw = drawable.getIntrinsicWidth();
        float dh = drawable.getIntrinsicHeight();
        if (dw <= 0 || dh <= 0) return;
        float scale = Math.min(getWidth() / dw, getHeight() / dh);
        minScale = scale;
        float dx = (getWidth() - dw * scale) / 2f;
        float dy = (getHeight() - dh * scale) / 2f;
        matrix.reset();
        matrix.postScale(scale, scale);
        matrix.postTranslate(dx, dy);
        setImageMatrix(matrix);
    }

    private float currentScale() {
        matrix.getValues(values);
        return values[Matrix.MSCALE_X];
    }

    private void clamp() {
        Drawable drawable = getDrawable();
        if (drawable == null) return;
        matrix.getValues(values);
        float scale = values[Matrix.MSCALE_X];
        float transX = values[Matrix.MTRANS_X];
        float transY = values[Matrix.MTRANS_Y];
        float contentW = drawable.getIntrinsicWidth() * scale;
        float contentH = drawable.getIntrinsicHeight() * scale;
        float minX = contentW > getWidth() ? getWidth() - contentW : (getWidth() - contentW) / 2f;
        float maxX = contentW > getWidth() ? 0 : minX;
        float minY = contentH > getHeight() ? getHeight() - contentH : (getHeight() - contentH) / 2f;
        float maxY = contentH > getHeight() ? 0 : minY;
        float dx = 0;
        float dy = 0;
        if (transX < minX) dx = minX - transX;
        if (transX > maxX) dx = maxX - transX;
        if (transY < minY) dy = minY - transY;
        if (transY > maxY) dy = maxY - transY;
        matrix.postTranslate(dx, dy);
    }
}
