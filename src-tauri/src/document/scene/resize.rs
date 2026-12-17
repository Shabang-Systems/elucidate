use super::{Content, Object, Point};
use serde::Deserialize;

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Handle {
    Nw,
    N,
    Ne,
    E,
    Se,
    S,
    Sw,
    W,
}

impl Handle {
    pub(super) fn direction(self) -> (f64, f64) {
        use Handle::*;
        match self {
            Nw => (-1., -1.),
            N => (0., -1.),
            Ne => (1., -1.),
            E => (1., 0.),
            Se => (1., 1.),
            S => (0., 1.),
            Sw => (-1., 1.),
            W => (-1., 0.),
        }
    }
}

impl Object {
    pub(super) fn reflect(&mut self, axis: usize) -> Result<(), &'static str> {
        match &mut self.content {
            Content::Path { nodes, .. } => {
                for node in nodes {
                    let component = if axis == 0 {
                        &mut node.anchor.x
                    } else {
                        &mut node.anchor.y
                    };
                    *component = 1. - *component;
                    for handle in node.handle.iter_mut().chain(&mut node.incoming) {
                        if axis == 0 {
                            handle.x = -handle.x;
                        } else {
                            handle.y = -handle.y;
                        }
                    }
                }
            }
            Content::Circle { arc: Some(arc) } => {
                arc.start = ((if axis == 0 { 180. } else { 0. }) - arc.start).rem_euclid(360.);
                arc.sweep = -arc.sweep;
            }
            Content::Image { mirror, .. } => {
                let axes = mirror.get_or_insert([false; 2]);
                axes[axis] = !axes[axis];
            }
            Content::Text { .. } => {
                let style = self
                    .style
                    .get_or_insert_with(|| super::style::Style::from(&self.content));
                let typography = style.typography.as_mut().ok_or("invalid_typography")?;
                let mirror = typography.mirror.get_or_insert([false; 2]);
                mirror[axis] = !mirror[axis];
            }
            _ => {}
        }
        Ok(())
    }

    // Resize in parent coordinates. Text overflow only affects rendering.
    pub(super) fn resize(
        &mut self,
        handle: Handle,
        delta: Point,
        fit: [bool; 2],
    ) -> Result<(), &'static str> {
        let (hx, hy) = handle.direction();
        if !delta.valid() {
            return Err("invalid_resize");
        }
        let dx = hx * delta.x;
        let dy = hy * delta.y;
        let (w, h) = if matches!(self.content, Content::Circle { .. }) {
            let diameter = self.width + (dx + dy) / (hx.abs() + hy.abs());
            (diameter, diameter)
        } else {
            (self.width + dx, self.height + dy)
        };
        // Retain the signed extent until the fixed anchor has been located.
        let flip_x = hx != 0. && w < 0.;
        let flip_y = hy != 0. && h < 0.;
        let (width, height) = (w.abs().max(1.), h.abs().max(1.));
        let local = Point {
            x: self.local.x
                + (self.width * (1. - hx) - width * (1. - if flip_x { -hx } else { hx })) / 2.,
            y: self.local.y
                + (self.height * (1. - hy) - height * (1. - if flip_y { -hy } else { hy })) / 2.,
        };
        if !local.valid() || !w.is_finite() || !h.is_finite() {
            return Err("invalid_resize");
        }
        if flip_x {
            self.reflect(0)?;
        }
        if flip_y {
            self.reflect(1)?;
        }
        if let Some(s) = &mut self.sizing {
            if fit[0] && hx != 0. {
                s.width = super::flex::Mode::Fill;
            } else if width != self.width {
                s.width = super::flex::Mode::Fixed;
                s.basis_width = width;
            }
            if fit[1] && hy != 0. {
                s.height = super::flex::Mode::Fill;
            } else if height != self.height {
                s.height = super::flex::Mode::Fixed;
                s.basis_height = height;
            }
        }
        if let Content::Text { auto_size, .. } = &mut self.content {
            *auto_size = false;
        }
        self.local = local;
        self.width = width;
        self.height = height;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resizing_preserves_anchor_and_membership() {
        let mut object = Object {
            pdf: None,
            pdf_index: None,
            pdf_page: None,
            playback: Default::default(),
            groups: vec![],
            style: None,
            frame: None,
            sizing: None,
            content: Content::Circle { arc: None },
            local: Point { x: 20., y: 40. },
            width: 100.,
            height: 100.,
            parent: Some("frame".into()),
        };
        object
            .resize(Handle::Nw, Point { x: -40., y: -20. }, [false; 2])
            .unwrap();
        assert_eq!((object.width, object.height), (130., 130.));
        assert_eq!(object.local, Point { x: -10., y: 10. });
        object
            .resize(Handle::E, Point { x: 20., y: 50. }, [false; 2])
            .unwrap();
        assert_eq!(object.local, Point { x: -10., y: 0. });
        assert_eq!(object.parent.as_deref(), Some("frame"));
        object.content = Content::Text {
            auto_size: false,
            text: "test".into(),
        };
        let delta = Point { x: 25., y: 40. };
        object.resize(Handle::S, delta, [false; 2]).unwrap();
        object.resize(Handle::W, delta, [false; 2]).unwrap();
        assert_eq!(
            (object.width, object.height, object.local.x),
            (125., 190., 15.)
        );
    }

    #[test]
    fn wrapping_does_not_change_the_text_frame() {
        let original = Object {
            pdf: None,
            pdf_index: None,
            pdf_page: None,
            playback: Default::default(),
            groups: vec![],
            style: None,
            frame: None,
            sizing: None,
            content: Content::Text {
                auto_size: false,
                text: "aoeuaoeu".into(),
            },
            local: Point { x: 10., y: 200. },
            parent: Some("frame".into()),
            width: 480.,
            height: 144.,
        };
        for (handle, dx) in [(Handle::E, -432.), (Handle::W, 432.)] {
            let mut object = original.clone();
            object
                .resize(handle, Point { x: dx, y: 30. }, [false; 2])
                .unwrap();
            assert_eq!(
                (object.width, object.local.y, object.height),
                (48., 200., 144.)
            );
            object
                .resize(handle, Point { x: -dx, y: -60. }, [false; 2])
                .unwrap();
            assert_eq!(object, original);
        }
    }
}
